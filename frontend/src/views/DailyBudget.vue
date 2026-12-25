<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { api, showToast } from '../api';
import { PhArrowLeft, PhCheck, PhMoney, PhShoppingCart, PhCalendarBlank, PhInfo } from '../utils/icons';
import { formatRp, formatThousandNumber, parseNumberInput, getIncomePeriods, sumIncomeInPeriod, sumExpensesInPeriod, sumShoppingInPeriod, calculateDailyRecommendation } from '../utils/helpers';
import SketchCard from '../components/SketchCard.vue';
import SketchBox from '../components/SketchBox.vue';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal.vue';
const emit = defineEmits(['close']);
const loading = ref(true);
const transactions = ref([]);
const categories = ref([]);

// Pemasukan per periode (default Rp 400.000 per 10 hari), tersimpan lokal.
const INCOME_AMOUNT_KEY = 'kendana_daily_income_amount';
const INCOME_PERIOD_KEY = 'kendana_daily_income_period_days';
const LEGACY_INCOME_KEY = 'kendana_daily_income_per_10d';
const CATEGORIES_KEY = 'kendana_monthly_shopping_category_ids';
const incomeAmount = ref(parseFloat(localStorage.getItem(INCOME_AMOUNT_KEY)) || parseFloat(localStorage.getItem(LEGACY_INCOME_KEY)) || 400000);
const incomePeriodDays = ref(Math.min(31, Math.max(1, parseInt(localStorage.getItem(INCOME_PERIOD_KEY)) || 10)));
const incomeDisplay = computed({
  get: () => formatThousandNumber(incomeAmount.value || ''),
  set: (val) => { incomeAmount.value = parseNumberInput(val, 12) || 0; }
});
const periodDaysDisplay = computed({
  get: () => String(incomePeriodDays.value),
  set: (val) => { incomePeriodDays.value = Math.min(31, Math.max(1, parseInt(String(val).replace(/\D/g, '')) || 1)); }
});
watch(incomeAmount, (val) => localStorage.setItem(INCOME_AMOUNT_KEY, String(val || 0)));
watch(incomePeriodDays, (val) => localStorage.setItem(INCOME_PERIOD_KEY, String(val)));
const periodPresets = [10, 15, 30];

// Preset pemasukan (kombinasi nominal + periode) yang disimpan pengguna.
const PRESETS_KEY = 'kendana_daily_income_presets';
const incomePresets = ref((() => { try { return JSON.parse(localStorage.getItem(PRESETS_KEY) || '[]') || []; } catch { return []; } })());
watch(incomePresets, (val) => localStorage.setItem(PRESETS_KEY, JSON.stringify(val)), { deep: true });
const formatShortAmount = (v) => {
  const trim = (n) => parseFloat(n.toFixed(1)).toString().replace('.', ',');
  if (v >= 1000000) return trim(v / 1000000) + 'jt';
  if (v >= 1000) return trim(v / 1000) + 'rb';
  return String(v);
};
// Preset terikat mode tempat ia dibuat: preset otomatis hanya muncul &
// terpakai di mode otomatis, preset belanja manual hanya di mode belanja manual
// (ikut menyimpan nilai belanja manualnya), preset sisa manual hanya di mode sisa
// manual (ikut menyimpan nilai sisanya). Preset lama tanpa mode dianggap otomatis.
const presetMode = (p) => p.mode || 'auto';
const visiblePresets = computed(() => incomePresets.value.filter(p => presetMode(p) === calcMode.value));
const presetLabel = (p) => {
  if (presetMode(p) === 'remainder') return `Sisa ${formatShortAmount(p.remainder || 0)}`;
  if (presetMode(p) === 'shopping') return `${formatShortAmount(p.amount)} · ${p.days} hari · belanja ${formatShortAmount(p.shopping || 0)}`;
  return `${formatShortAmount(p.amount)} · ${p.days} hari`;
};
const isPresetActive = (p) => {
  if (presetMode(p) !== calcMode.value) return false;
  if (presetMode(p) === 'remainder') return p.remainder === Number(manualRemainderByPeriod.value[currentPeriodKey.value] || 0);
  if (presetMode(p) === 'shopping' && p.shopping !== Number(manualShoppingByPeriod.value[currentPeriodKey.value] || 0)) return false;
  return p.amount === Number(incomeAmount.value) && p.days === incomePeriodDays.value;
};
const applyPreset = (p) => {
  if (p.amount) incomeAmount.value = p.amount;
  if (p.days) incomePeriodDays.value = p.days;
  calcMode.value = presetMode(p);
  const key = currentPeriodKey.value;
  if (key && presetMode(p) === 'shopping' && p.shopping != null) {
    manualShoppingByPeriod.value = { ...manualShoppingByPeriod.value, [key]: p.shopping };
  }
  if (key && presetMode(p) === 'remainder' && p.remainder != null) {
    manualRemainderByPeriod.value = { ...manualRemainderByPeriod.value, [key]: p.remainder };
  }
};
const saveCurrentPreset = () => {
  const mode = calcMode.value;
  const amount = Number(incomeAmount.value) || 0;
  const days = incomePeriodDays.value;
  let preset;
  if (mode === 'remainder') {
    const remainder = Number(manualRemainderByPeriod.value[currentPeriodKey.value] || 0);
    if (!remainder) { showToast('Isi sisa manual dulu sebelum menyimpan preset', 'error'); return; }
    preset = { mode, amount, days, remainder };
  } else if (mode === 'shopping') {
    const shopping = Number(manualShoppingByPeriod.value[currentPeriodKey.value] || 0);
    if (!amount) { showToast('Isi nominal pemasukan dulu sebelum menyimpan preset', 'error'); return; }
    if (!shopping) { showToast('Isi belanja manual dulu sebelum menyimpan preset', 'error'); return; }
    preset = { mode, amount, days, shopping };
  } else {
    if (!amount) { showToast('Isi nominal pemasukan dulu sebelum menyimpan preset', 'error'); return; }
    preset = { mode, amount, days };
  }
  const dupe = incomePresets.value.some(p => presetMode(p) === preset.mode
    && p.amount === preset.amount && p.days === preset.days
    && (p.shopping || 0) === (preset.shopping || 0) && (p.remainder || 0) === (preset.remainder || 0));
  if (dupe) { showToast('Preset ini sudah tersimpan', 'error'); return; }
  incomePresets.value = [...incomePresets.value, preset];
  showToast('Preset disimpan', 'success');
};
const showDeletePresetConfirm = ref(false);
const presetToDelete = ref(null);
const askDeletePreset = (preset) => {
  presetToDelete.value = preset;
  showDeletePresetConfirm.value = true;
};
const confirmDeletePreset = () => {
  if (presetToDelete.value) {
    incomePresets.value = incomePresets.value.filter(p => p !== presetToDelete.value);
    showToast('Preset dihapus', 'success');
  }
  presetToDelete.value = null;
  showDeletePresetConfirm.value = false;
};
const cancelDeletePreset = () => { presetToDelete.value = null; };

// Periode pemasukan bulan ini: mulai tgl 1, lalu tiap `incomePeriodDays` hari
// (mis. 1–10, 11–20, 21–31 untuk 10 hari). Tiap periode mulai segar dengan
// pemasukan penuh; sisa periode sebelumnya tidak ikut dihitung.
const now = new Date();
const periodsThisMonth = computed(() => getIncomePeriods(now.getFullYear(), now.getMonth(), incomePeriodDays.value));
const currentPeriod = computed(() =>
  periodsThisMonth.value.find(p => now.getDate() >= p.startDay && now.getDate() <= p.endDay)
  || periodsThisMonth.value[periodsThisMonth.value.length - 1]);
const currentPeriodKey = computed(() => currentPeriod.value?.key || '');
const monthName = (year, month) => new Date(year, month, 1).toLocaleDateString('id-ID', { month: 'long' });

// Isi manual per periode: { 'YYYY-MM-DD': nominal } dengan kunci = tanggal mulai periode.
// Kosong = pakai dari transaksi/hitungan otomatis.
const MANUAL_SHOPPING_KEY = 'kendana_daily_manual_shopping';
const MANUAL_REMAINDER_KEY = 'kendana_daily_manual_remainder';
const loadPeriodMap = (key) => { try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { return {}; } };
const manualShoppingByPeriod = ref(loadPeriodMap(MANUAL_SHOPPING_KEY));
const manualRemainderByPeriod = ref(loadPeriodMap(MANUAL_REMAINDER_KEY));
watch(manualShoppingByPeriod, (val) => localStorage.setItem(MANUAL_SHOPPING_KEY, JSON.stringify(val)), { deep: true });
watch(manualRemainderByPeriod, (val) => localStorage.setItem(MANUAL_REMAINDER_KEY, JSON.stringify(val)), { deep: true });

// Isian manual terikat kunci periode, yang berubah saat jumlah hari periode berubah
// (mis. preset 30 hari diterapkan saat periode 10 hari). Pindahkan isian periode ini
// ke kunci baru supaya belanja/sisa manual tidak terlihat hilang.
const periodKeyForDays = (days) => {
  const periods = getIncomePeriods(now.getFullYear(), now.getMonth(), days);
  return periods.find(p => now.getDate() >= p.startDay && now.getDate() <= p.endDay)?.key || periods[periods.length - 1]?.key || '';
};
watch(incomePeriodDays, (newDays, oldDays) => {
  if (!oldDays || newDays === oldDays) return;
  const oldKey = periodKeyForDays(oldDays);
  const newKey = periodKeyForDays(newDays);
  if (!oldKey || !newKey || oldKey === newKey) return;
  const migrate = (mapRef) => {
    if (mapRef.value[oldKey] != null && mapRef.value[newKey] == null) {
      const next = { ...mapRef.value, [newKey]: mapRef.value[oldKey] };
      delete next[oldKey];
      mapRef.value = next;
    }
  };
  migrate(manualShoppingByPeriod);
  migrate(manualRemainderByPeriod);
});

// Input manual periode ini; mengosongkan input menghapus override periode ini.
const makePeriodDisplay = (mapRef) => computed({
  get: () => formatThousandNumber(mapRef.value[currentPeriodKey.value] ?? ''),
  set: (val) => {
    const num = parseNumberInput(val, 12);
    const next = { ...mapRef.value };
    if (num === '' || Number(num) <= 0 || !currentPeriodKey.value) delete next[currentPeriodKey.value];
    else next[currentPeriodKey.value] = Number(num);
    mapRef.value = next;
  }
});
const manualShoppingDisplay = makePeriodDisplay(manualShoppingByPeriod);
const manualRemainderDisplay = makePeriodDisplay(manualRemainderByPeriod);

// Satu mode hitung aktif: 'auto' | 'shopping' | 'remainder'. Hanya mode ini yang dipakai,
// supaya tidak ada isian manual yang diam-diam tidak berpengaruh.
const CALC_MODE_KEY = 'kendana_daily_calc_mode';
const calcMode = ref(localStorage.getItem(CALC_MODE_KEY)
  || (manualRemainderByPeriod.value[currentPeriodKey.value] != null ? 'remainder'
    : manualShoppingByPeriod.value[currentPeriodKey.value] != null ? 'shopping' : 'auto'));
watch(calcMode, (val) => localStorage.setItem(CALC_MODE_KEY, val));

// Belanja manual periode ini diisi sekali dari belanja periode sebelumnya.
// Tetap bisa diubah/dikosongkan sesudahnya.
const SEEDED_KEY = 'kendana_daily_manual_seeded_periods';
const seededPeriods = ref((() => { try { return JSON.parse(localStorage.getItem(SEEDED_KEY) || '[]') || []; } catch { return []; } })());
const seedManualDefaults = () => {
  const curKey = currentPeriodKey.value;
  if (!curKey || seededPeriods.value.includes(curKey)) return;
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevPeriods = getIncomePeriods(prevMonthDate.getFullYear(), prevMonthDate.getMonth(), incomePeriodDays.value);
  const idx = periodsThisMonth.value.findIndex(p => p.key === curKey);
  const prevPeriod = idx > 0 ? periodsThisMonth.value[idx - 1] : prevPeriods[prevPeriods.length - 1];
  if (!prevPeriod) return;
  const prevManual = manualShoppingByPeriod.value[prevPeriod.key];
  const prevRecorded = sumShoppingInPeriod(transactions.value, selectedCategoryIds.value, prevPeriod.startDate, prevPeriod.endDate).total;
  const prevShopping = prevManual ?? prevRecorded;
  if (manualShoppingByPeriod.value[curKey] == null && prevShopping > 0) {
    manualShoppingByPeriod.value = { ...manualShoppingByPeriod.value, [curKey]: prevShopping };
  }
  seededPeriods.value = [...seededPeriods.value, curKey];
  localStorage.setItem(SEEDED_KEY, JSON.stringify(seededPeriods.value));
};

// Kategori yang dihitung sebagai belanja (internet, dapur, dll.).
const selectedCategoryIds = ref([]);
watch(selectedCategoryIds, (val) => localStorage.setItem(CATEGORIES_KEY, JSON.stringify(val)), { deep: true });

const expenseCategories = computed(() => categories.value.filter(c => c.type_id === 2 || c.type_name === 'Expense'));

const toggleCategory = (id) => {
  const idx = selectedCategoryIds.value.indexOf(id);
  if (idx > -1) selectedCategoryIds.value.splice(idx, 1);
  else selectedCategoryIds.value.push(id);
};

const loadData = async () => {
  loading.value = true;
  try {
    const [txRes, catRes] = await Promise.all([api.getTransactions(), api.getCategories()]);
    transactions.value = txRes || [];
    categories.value = catRes || [];
    // Default kategori: yang namanya mengandung belanja/internet/pulsa (sekali, saat belum pernah dipilih).
    if (!localStorage.getItem(CATEGORIES_KEY)) {
      selectedCategoryIds.value = expenseCategories.value
        .filter(c => /belanja|internet|pulsa/i.test(c.category_name || ''))
        .map(c => c.id);
    } else {
      selectedCategoryIds.value = (JSON.parse(localStorage.getItem(CATEGORIES_KEY) || '[]') || [])
        .filter(id => expenseCategories.value.some(c => c.id === id));
    }
    seedManualDefaults();
  } catch (err) {
    transactions.value = [];
    categories.value = [];
    showToast(err.message, 'error');
  } finally {
    loading.value = false;
  }
};

// Satu baris per periode bulan ini, untuk daftar "Periode bulan ini".
const buildPeriodRow = (period) => {
  const isCurrent = period.key === currentPeriodKey.value;
  const recorded = sumShoppingInPeriod(transactions.value, selectedCategoryIds.value, period.startDate, period.endDate);
  const recordedIncome = sumIncomeInPeriod(transactions.value, period.startDate, period.endDate);
  const recordedExpenses = sumExpensesInPeriod(transactions.value, period.startDate, period.endDate);
  const otherExpenses = Math.max(0, recordedExpenses.total - recorded.total);
  const periodIncome = recordedIncome.count ? recordedIncome.total : incomeAmount.value;
  const manualShopping = manualShoppingByPeriod.value[period.key];
  const useManualShopping = isCurrent && calcMode.value === 'shopping' && manualShopping != null;
  const effectiveTotal = useManualShopping ? manualShopping : recorded.total;
  const totalExpenses = useManualShopping
    ? effectiveTotal + otherExpenses.total
    : recordedExpenses.total;
  const remainderActive = isCurrent && calcMode.value === 'remainder' && manualRemainderByPeriod.value[period.key] != null;
  const periodLength = period.endDay - period.startDay + 1;
  const daysRemaining = isCurrent ? period.endDay - now.getDate() + 1 : periodLength;
  const rec = calculateDailyRecommendation({
    incomeAmount: periodIncome,
    periodDays: periodLength,
    expenseTotal: totalExpenses,
    remainingDays: daysRemaining,
    remainderOverride: remainderActive ? manualRemainderByPeriod.value[period.key] : undefined
  });
  return {
    ...period, ...rec, isCurrent,
    isFuture: period.startDay > now.getDate(),
    periodLength, recordedIncome: recordedIncome.total, incomeSource: recordedIncome.count ? 'transaksi' : 'estimasi',
    recordedTotal: recorded.total, recordedDays: recorded.days, effectiveTotal, totalExpenses,
    shoppingSource: useManualShopping ? 'manual' : 'transaksi',
    hasManualRemainder: remainderActive,
    rangeLabel: `${period.startDay}–${period.endDay} ${monthName(now.getFullYear(), now.getMonth())}`
  };
};

const periodRows = computed(() => periodsThisMonth.value.map(buildPeriodRow));
const currentRow = computed(() => periodRows.value.find(r => r.isCurrent) || periodRows.value[0]);

const modeLabel = computed(() => ({ auto: 'Otomatis', shopping: 'Belanja manual', remainder: 'Sisa manual' }[calcMode.value]));

onMounted(loadData);
</script>

<template>
  <div class="flex flex-col h-screen min-h-0">
    <div
      class="page-header sticky top-0 z-50 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 shadow-xs shrink-0">
      <button @click="emit('close')"
        class="w-10 h-10 flex items-center justify-center text-accent transition-colors cursor-pointer"
        aria-label="Kembali ke halaman lainnya">
        <PhArrowLeft :size="24" />
      </button>
      <h3 class="page-header-title text-sm font-black text-slate-900 tracking-wide">Rekomendasi Harian</h3>
      <span class="w-10 h-10"></span>
    </div>

    <div class="flex-1 overflow-y-auto px-4 py-4 space-y-4 pb-6">
      <div v-if="loading" class="animate-pulse space-y-3">
        <SketchBox class="h-36 bg-white"></SketchBox>
        <SketchBox class="h-40 bg-white"></SketchBox>
      </div>

      <template v-else>
        <!-- 1. Jawaban periode ini: satu angka + satu kalimat rumus -->
        <SketchCard v-if="currentRow" class="bg-white p-5 space-y-3"
          :class="currentRow.isOver ? 'border-rose-200' : ''">
          <p class="text-[11px] font-bold text-slate-400 flex items-center gap-1.5 flex-wrap">
            <PhCalendarBlank :size="14" class="text-accent shrink-0" />
            Periode {{ currentRow.rangeLabel }}
            <span
              class="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-400 uppercase tracking-wide">{{
              modeLabel }}</span>
          </p>

          <SketchBox v-if="currentRow.isOver" class="bg-rose-50 p-3.5 text-[12px] text-rose-600 font-bold leading-snug">
            Sisa anggaran periode ini minus {{ formatRp(Math.abs(currentRow.remainder)) }}.
            Anggaran harian Rp 0 sampai pemasukan berikutnya masuk.
          </SketchBox>
          <template v-else>
            <div class="space-y-1">
              <p class="text-[11px] font-bold text-slate-500">Hari ini boleh pakai kira-kira</p>
              <p class="text-3xl font-black text-accent tracking-tight leading-none">
                {{ formatRp(currentRow.daily) }}<span class="text-sm font-bold text-slate-400"> /hari</span>
              </p>
            </div>
            <p class="text-[12px] text-slate-600 leading-relaxed">
              <template v-if="currentRow.hasManualRemainder">Sisa yang kamu isi <b class="text-slate-800">{{
                formatRp(currentRow.remainder) }}</b> dibagi {{ currentRow.daysRemaining }} hari tersisa.</template>
              <template v-else>{{ currentRow.incomeSource === 'transaksi' ? 'Pemasukan tercatat' : 'Estimasi pemasukan' }}
                {{ formatRp(currentRow.periodIncome) }} − pengeluaran {{ formatRp(currentRow.totalExpenses) }} = sisa
                <b class="text-slate-800">{{ formatRp(currentRow.remainder) }}</b>, dibagi {{ currentRow.daysRemaining
                }} hari tersisa.</template>
            </p>
            <p v-if="currentRow.shoppingSource !== 'manual' && currentRow.recordedDays.length"
              class="text-[11px] text-slate-400 leading-snug">
              Belanja periode ini tercatat tgl {{ currentRow.recordedDays.join(', ') }}.
            </p>
            <p v-else-if="!currentRow.hasManualRemainder && currentRow.totalExpenses === 0"
              class="text-[11px] text-slate-400 leading-snug flex gap-1.5">
              <PhInfo :size="13" class="shrink-0 mt-px" />
              <span>Belum ada pengeluaran tercatat. {{ currentRow.incomeSource === 'transaksi' ? 'Pemasukan tercatat' : 'Estimasi pemasukan' }}
                {{ formatRp(currentRow.periodIncome) }} dibagi {{ currentRow.daysRemaining }} hari tersisa.</span>
            </p>
          </template>
        </SketchCard>

        <!-- 2. Semua periode bulan ini, sekilas -->
        <div class="space-y-2">
          <h4 class="text-sm font-black text-slate-800 px-1">Periode bulan ini</h4>
          <SketchCard class="bg-white px-4">
            <div v-for="(row, i) in periodRows" :key="row.key" class="flex items-center justify-between gap-3 py-3"
              :class="[i > 0 ? 'border-t border-slate-100' : '', row.isFuture ? 'opacity-50' : '']">
              <div class="min-w-0">
                <p class="text-[13px] font-black tracking-tight"
                  :class="row.isCurrent ? 'text-accent' : 'text-slate-800'">
                  {{ row.rangeLabel }}<span v-if="row.isCurrent" class="text-[10px] font-bold text-slate-400"> •
                    sekarang</span>
                </p>
                <p class="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  <template v-if="row.hasManualRemainder">Sisa manual {{ formatRp(row.remainder) }}</template>
                  <template v-else>
                    {{ row.incomeSource === 'transaksi' ? 'Pemasukan tercatat' : 'Estimasi pemasukan' }}
                    {{ formatRp(row.periodIncome) }} • pengeluaran {{ formatRp(row.totalExpenses) }}
                    <template v-if="row.effectiveTotal > 0"> • belanja bulanan {{ formatRp(row.effectiveTotal) }}</template>
                    <template v-if="row.shoppingSource === 'manual'"> (manual)</template>
                    <template v-else-if="row.recordedDays.length"> • tgl {{ row.recordedDays.join(', ') }}</template>
                  </template>
                  <span v-if="row.isOver" class="text-rose-500 font-bold"> • lebih dari pemasukan</span>
                </p>
              </div>
              <p class="text-[14px] font-black tracking-tight shrink-0"
                :class="row.isOver ? 'text-rose-600' : (row.isCurrent ? 'text-accent' : 'text-slate-700')">
                {{ row.isOver ? 'Rp 0' : formatRp(row.daily) }}<span class="text-[10px] font-bold text-slate-400">
                  /hari</span>
              </p>
            </div>
            <p class="text-[11px] text-slate-400 leading-snug border-t border-slate-100 py-3">
              Pemasukan yang tercatat dipakai sesuai jumlah tiap periode. Jika belum dicatat, rekomendasi memakai
              estimasi {{ formatRp(incomeAmount) }}; semua pengeluaran periode itu mengurangi sisa anggaran.
            </p>
          </SketchCard>
        </div>

        <!-- 3. Pilih cara hitung -->
        <SketchCard class="bg-white p-5 space-y-5">
          <div>
            <h4 class="text-sm font-black text-slate-800">Cara menghitung</h4>
            <p class="text-[11px] text-slate-400 leading-snug mt-1">Pilih satu cara. Hanya isian dari cara yang dipilih
              yang
              dipakai.</p>
          </div>

          <div class="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
            <button type="button" @click="calcMode = 'auto'"
              class="py-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer"
              :class="calcMode === 'auto' ? 'bg-white text-accent shadow-xs' : 'text-slate-500'">Otomatis</button>
            <button type="button" @click="calcMode = 'shopping'"
              class="py-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer"
              :class="calcMode === 'shopping' ? 'bg-white text-accent shadow-xs' : 'text-slate-500'">Belanja
              manual</button>
            <button type="button" @click="calcMode = 'remainder'"
              class="py-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer"
              :class="calcMode === 'remainder' ? 'bg-white text-accent shadow-xs' : 'text-slate-500'">Sisa
              manual</button>
          </div>

          <!-- Preset pemasukan: selalu tampil di semua mode -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <p class="text-[12px] font-bold text-slate-700">Preset pemasukan</p>
              <button type="button" @click="saveCurrentPreset"
                class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-accent/10 text-accent active:scale-95 transition-all cursor-pointer shrink-0">+
                Simpan saat ini</button>
            </div>
            <div v-if="visiblePresets.length" class="flex flex-wrap gap-1.5">
              <span v-for="(p, i) in visiblePresets" :key="i"
                class="inline-flex items-center rounded-lg text-[11px] font-bold transition-all"
                :class="isPresetActive(p) ? 'bg-accent text-white' : 'bg-slate-100 text-slate-600'">
                <button type="button" @click="applyPreset(p)" class="pl-2.5 pr-1 py-1.5 cursor-pointer">{{ presetLabel(p) }}</button>
                <button type="button" @click="askDeletePreset(p)" aria-label="Hapus preset"
                  class="pr-2 pl-0.5 py-1.5 opacity-60 hover:opacity-100 cursor-pointer">×</button>
              </span>
            </div>
            <p v-else class="text-[11px] text-slate-400 leading-snug">Belum ada preset di mode {{ modeLabel }}. Atur isian sesuai mode ini, lalu tekan “Simpan saat ini”.</p>
            <p class="text-[11px] text-slate-400 leading-snug">Preset hanya muncul di mode tempat ia disimpan. Preset belanja manual ikut menyimpan nilai belanja manualnya, preset sisa manual ikut menyimpan nilai sisanya.</p>
          </div>

          <!-- Pemasukan: transaksi tercatat per periode dipakai otomatis; angka ini menjadi estimasi bila belum ada. -->
          <div v-if="calcMode !== 'remainder'" class="space-y-2">
            <label class="text-[12px] font-bold text-slate-700 flex items-center gap-1.5">
              <PhMoney :size="15" class="text-accent shrink-0" /> Estimasi pemasukan per periode
            </label>
            <div class="flex items-center gap-2">
              <span class="text-[12px] text-slate-400 shrink-0">Rp</span>
              <input v-model="incomeDisplay" type="text" inputmode="numeric" placeholder="400000"
                class="flex-1 min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-800 text-right focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent" />
              <span class="text-[12px] text-slate-400 shrink-0">tiap</span>
              <input v-model="periodDaysDisplay" type="text" inputmode="numeric"
                class="w-16 shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2.5 text-sm font-bold text-slate-800 text-center focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent" />
              <span class="text-[12px] text-slate-400 shrink-0">hari</span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button v-for="days in periodPresets" :key="days" type="button" @click="incomePeriodDays = days"
                class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer"
                :class="incomePeriodDays === days ? 'bg-accent text-white' : 'bg-slate-100 text-slate-500'">
                {{ days }} hari
              </button>
            </div>
            <p class="text-[11px] text-slate-400 leading-snug">Contoh: pemasukan setiap 10 hari membentuk sekitar 3 periode
              per bulan (tgl 1–10, 11–20, 21–akhir bulan). Jika transaksi pemasukan dicatat, jumlah aktual tiap periode
              akan digunakan otomatis.</p>
          </div>

          <!-- Mode otomatis: belanja dari transaksi pada periode ini -->
          <div v-if="calcMode === 'auto'" class="space-y-2">
            <p class="text-[12px] font-bold text-slate-700">Belanja periode ini dihitung dari transaksi</p>
            <p class="text-[11px] text-slate-400 leading-snug">Kategori terpilih dianggap sebagai belanja bulanan. Pengeluaran
              kategori lain yang sudah dicatat juga mengurangi sisa anggaran. Belanja terpilih di periode ini: <b class="text-slate-500">{{
                formatRp(currentRow?.recordedTotal
                || 0) }}</b>.<template v-if="currentRow?.recordedDays.length"> Tgl {{ currentRow.recordedDays.join(', ')
                }}.</template></p>
            <div v-if="expenseCategories.length" class="flex flex-wrap gap-1.5">
              <button v-for="c in expenseCategories" :key="c.id" type="button" @click="toggleCategory(c.id)"
                class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                :class="selectedCategoryIds.includes(c.id) ? 'text-accent bg-accent/5 ring-1 ring-accent' : 'text-slate-500 bg-slate-50'">
                <PhCheck v-if="selectedCategoryIds.includes(c.id)" :size="12" />
                {{ c.category_name }}
              </button>
            </div>
            <p v-else class="text-[11px] text-slate-400">Belum ada kategori pengeluaran. Buat dulu lewat menu Kategori
              di tab
              Lainnya.</p>
          </div>

          <!-- Mode belanja manual -->
          <div v-else-if="calcMode === 'shopping'" class="space-y-2">
            <label class="text-[12px] font-bold text-slate-700 flex items-center gap-1.5">
              <PhShoppingCart :size="15" class="text-accent shrink-0" /> Total belanja periode ini (Rp)
            </label>
            <input v-model="manualShoppingDisplay" type="text" inputmode="numeric"
              :placeholder="formatThousandNumber(currentRow?.recordedTotal || '') || '0'"
              class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-800 text-right focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent" />
            <p class="text-[11px] text-slate-400 leading-snug">
              Terisi otomatis dari belanja periode lalu — ubah bila berbeda. Dari transaksi periode ini tercatat <b
                class="text-slate-500">{{ formatRp(currentRow?.recordedTotal || 0) }}</b>; angka di isian ini yang
              dipakai untuk belanja bulanan, pengeluaran kategori lain yang tercatat tetap dihitung.
            </p>
          </div>

          <!-- Mode sisa manual -->
          <div v-else-if="calcMode === 'remainder'" class="space-y-2">
            <label class="text-[12px] font-bold text-slate-700 flex items-center gap-1.5">
              <PhMoney :size="15" class="text-accent shrink-0" /> Sisa uang periode ini (Rp)
            </label>
            <input v-model="manualRemainderDisplay" type="text" inputmode="numeric" placeholder="0"
              class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-800 text-right focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent" />
            <p class="text-[11px] text-slate-400 leading-snug">
              Uang yang masih ada untuk periode ini. Anggaran harian = angka ini ÷
              {{ currentRow?.daysRemaining || incomePeriodDays }} hari tersisa. Transaksi pemasukan dan pengeluaran tidak
              dihitung lagi di mode ini.
            </p>
          </div>

          <p class="text-[11px] text-slate-400 leading-snug border-t border-slate-100 pt-3">
            Pilihan cara hitung dan semua isian tersimpan otomatis di perangkat ini. Isian manual berlaku untuk periode
            ini
            saja; periode berikutnya belanja manual terisi lagi dari belanja periode sebelumnya.
          </p>
        </SketchCard>
      </template>
    </div>

    <ConfirmDeleteModal
      v-model:show="showDeletePresetConfirm"
      title="Hapus Preset"
      :message="`Hapus preset ${presetToDelete ? presetLabel(presetToDelete) : ''}? Preset ini akan dihapus dari daftar dan tidak bisa dikembalikan.`"
      confirm-text="Ya, Hapus"
      cancel-text="Batal"
      @confirm="confirmDeletePreset"
      @cancel="cancelDeletePreset"
    />
  </div>
</template>
