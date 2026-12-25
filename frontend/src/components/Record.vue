<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { api, showToast } from '../api';
import Keypad from './Keypad.vue';
import Calendar from './Calendar.vue';
import ConfirmDeleteModal from './ConfirmDeleteModal.vue';
import { PhArrowLeft, PhCalendarDots, PhKeyboard, PhTrash, PhFloppyDisk, PhSwap, PhWarning, PhPencil, PhCamera, PhMagicWand } from "../utils/icons";
import SketchTabs from './SketchTabs.vue';
import SketchInput from './SketchInput.vue';
import SketchButton from './SketchButton.vue';
import SketchBox from './SketchBox.vue';

const props = defineProps({
  editTransaction: {
    type: Object,
    default: null
  }
});

const emit = defineEmits(['close', 'created']);

const typeId = ref(2); // 2.expense 1.income 3.transfer 4.debt 5.receivable
const mainTab = ref('Expense');
const amountStr = ref('0');
const categoryId = ref(null);
const sourceWalletId = ref(null);
const destWalletId = ref(null);
const notes = ref('');
const isNotesFocused = ref(false);
const partyName = ref('');

const getLocalDateStr = (dateObj) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const todayStr = computed(() => getLocalDateStr(new Date()));
const yesterdayStr = computed(() => getLocalDateStr(new Date(Date.now() - 86400000)));

const getNowStr = () => {
  const now = new Date();
  const dStr = getLocalDateStr(now);
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${dStr} ${h}:${m}`;
};

const date = ref(getNowStr());

const showDateModal = ref(false);

const monthNames = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const showKeypad = ref(true);

const categories = ref([]);
const wallets = ref([]);
const subjects = ref([]);
const loading = ref(false);
const errorMsg = ref('');

const showWalletModal = ref(false);
const walletModalMode = ref('source');

const TYPE_ITEMS = [
  { id: 2, tab: 'Expense', label: 'Pengeluaran', icon: 'PhArrowUpRight', activeBg: 'bg-accent text-white' },
  { id: 1, tab: 'Income', label: 'Pemasukan', icon: 'PhArrowDownLeft', activeBg: 'bg-accent text-white' },
  { id: 3, tab: 'Transfer', label: 'Transfer', icon: 'PhArrowsLeftRight', activeBg: 'bg-accent text-white' },
  { id: 4, tab: 'Debt', label: 'Hutang', icon: 'PhHandshake', activeBg: 'bg-accent text-white' },
  { id: 5, tab: 'Receivable', label: 'Piutang', icon: 'PhCoins', activeBg: 'bg-accent text-white' }
];

// Daftar tab tipe untuk SketchTabs (ikon di-resolve ke komponen).
const typeTabs = TYPE_ITEMS.map(item => ({
  value: item.id,
  label: item.label,
  icon: resolveIcon(item.icon)
}));

const filteredCategories = computed(() => {
  const cats = categories.value.filter(c => c.type_id === typeId.value);
  const storedOrderStr = localStorage.getItem(`cat_order_${typeId.value}`);
  if (storedOrderStr) {
    try {
      const order = JSON.parse(storedOrderStr);
      return [...cats].sort((a, b) => {
        const idxA = order.indexOf(a.id);
        const idxB = order.indexOf(b.id);
        const valA = idxA === -1 ? 999999 : idxA;
        const valB = idxB === -1 ? 999999 : idxB;
        return valA - valB;
      });
    } catch (e) {
      console.error(e);
    }
  }
  return cats;
});

const newCatName = ref('');
const newCatIcon = ref('PhShoppingCart');
const showAddCategorySheet = ref(false);
const categoryTab = ref('list');

import { ICON_GROUPS } from '../utils/iconList';
import { resolveIcon } from '../utils/helpers';

const handleAddCategory = async () => {
  if (!newCatName.value.trim()) {
    showToast('Nama kategori tidak boleh kosong', 'error');
    return;
  }
  try {
    const newCat = await api.createCategory({
      category_name: newCatName.value.trim(),
      type_id: typeId.value,
      icon: newCatIcon.value || 'PhShoppingCart'
    });
    newCatName.value = '';
    newCatIcon.value = 'PhShoppingCart';
    showAddCategorySheet.value = false;

    showToast('Kategori berhasil ditambahkan', 'success');

    const cats = await api.getCategories();
    categories.value = cats;

    if (newCat && newCat.id) {
      categoryId.value = newCat.id;
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const showEditCategorySheet = ref(false);
const editingCategory = ref(null);
const editCatName = ref('');
const editCatIcon = ref('PhShoppingCart');

const openEditCategory = (cat) => {
  editingCategory.value = cat;
  editCatName.value = cat.category_name;
  editCatIcon.value = cat.icon || 'PhShoppingCart';
  showEditCategorySheet.value = true;
};

const handleUpdateCategory = async () => {
  if (!editCatName.value.trim()) {
    showToast('Nama kategori tidak boleh kosong', 'error');
    return;
  }
  try {
    await api.updateCategory(editingCategory.value.id, {
      category_name: editCatName.value.trim(),
      icon: editCatIcon.value,
      type_id: editingCategory.value.type_id
    });
    showToast('Kategori berhasil diperbarui', 'success');
    showEditCategorySheet.value = false;
    editingCategory.value = null;

    const cats = await api.getCategories();
    categories.value = cats;
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const handleDeleteCategory = async () => {
  if (!confirm('Apakah Anda yakin ingin menghapus kategori ini? Semua transaksi terkait kategori ini juga akan terhapus.')) {
    return;
  }
  try {
    await api.deleteCategory(editingCategory.value.id);
    showToast('Kategori berhasil dihapus', 'success');
    showEditCategorySheet.value = false;
    editingCategory.value = null;

    const cats = await api.getCategories();
    categories.value = cats;

    if (categoryId.value === editingCategory.value.id) {
      categoryId.value = null;
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const draggedIdx = ref(null);

const dragStart = (idx) => {
  draggedIdx.value = idx;
};

const dragOverItem = (targetIdx, event) => {
  if (draggedIdx.value === null || draggedIdx.value === targetIdx) return;

  const rect = event.currentTarget.getBoundingClientRect();
  const relativeY = event.clientY - rect.top;
  const height = rect.bottom - rect.top;

  const isMovingDown = targetIdx > draggedIdx.value;
  if (isMovingDown && relativeY < height / 2) {
    return;
  }
  if (!isMovingDown && relativeY > height / 2) {
    return;
  }

  const list = [...filteredCategories.value];
  const draggedItem = list[draggedIdx.value];
  list.splice(draggedIdx.value, 1);
  list.splice(targetIdx, 0, draggedItem);

  const orderIds = list.map(c => c.id);
  localStorage.setItem(`cat_order_${typeId.value}`, JSON.stringify(orderIds));

  const remaining = categories.value.filter(c => c.type_id !== typeId.value);
  categories.value = [...list, ...remaining];

  draggedIdx.value = targetIdx;
};

const dragEnd = () => {
  draggedIdx.value = null;
};

const liquidWallets = computed(() => {
  return wallets.value.filter(w => w.group_type !== 'System');
});

const selectedSourceWallet = computed(() => wallets.value.find(w => w.id === sourceWalletId.value));
const selectedDestWallet = computed(() => wallets.value.find(w => w.id === destWalletId.value));

const selectedDebtWallet = computed(() => {
  const src = wallets.value.find(w => w.id === sourceWalletId.value);
  const dst = wallets.value.find(w => w.id === destWalletId.value);
  if (src && src.group_type !== 'System') return src;
  if (dst && dst.group_type !== 'System') return dst;
  return null;
});

const debtWalletMode = computed(() => {
  const src = wallets.value.find(w => w.id === sourceWalletId.value);
  if (src && src.group_type !== 'System') return 'source';
  return 'dest';
});



const formattedDateLabel = computed(() => {
  const [datePart, timePart] = date.value.split(' ');

  if (datePart === todayStr.value) {
    const displayTime = (props.editTransaction && timePart) ? ` ${timePart}` : '';
    return `Hari Ini${displayTime}`;
  }

  const parts = datePart.split('-');
  if (parts.length === 3) {
    const d = parseInt(parts[2]);
    const m = monthNames[parseInt(parts[1]) - 1].slice(0, 3);
    const displayTime = timePart ? ` ${timePart}` : '';
    return `${d} ${m}${displayTime}`;
  }
  return date.value;
});

const swapWallets = () => {
  const tmp = sourceWalletId.value;
  sourceWalletId.value = destWalletId.value;
  destWalletId.value = tmp;
};

const populateForEdit = () => {
  const t = props.editTransaction;
  typeId.value = t.type_id;
  const typeItem = TYPE_ITEMS.find(item => item.id === t.type_id);
  mainTab.value = typeItem ? typeItem.tab : 'Expense';
  amountStr.value = Math.round(parseFloat(t.amount)).toString();
  categoryId.value = t.category_id;
  sourceWalletId.value = t.source_wallet_id;
  destWalletId.value = t.destination_wallet_id;
  notes.value = t.notes || '';
  partyName.value = (t.subject && t.subject !== '-') ? t.subject : '';
  if (t.date) {
    const d = new Date(t.date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    date.value = `${y}-${m}-${day} ${h}:${min}`;
  }
};

const loadOptions = async () => {
  try {
    const [cats, wals] = await Promise.all([api.getCategories(), api.getWallets()]);
    categories.value = cats;
    wallets.value = wals;
    if (props.editTransaction) {
      populateForEdit();
    } else {
      handleTypeChange(2, 'Expense');
    }
  } catch (err) {
    errorMsg.value = err.message;
  }
};

const isDebtOrReceivable = computed(() => typeId.value === 4 || typeId.value === 5);

const getLastWallets = (tId) => {
  try {
    return JSON.parse(localStorage.getItem(`last_wallets_${tId}`) || '{}');
  } catch (e) {
    return {};
  }
};

const isAvailableWallet = (walletId) => {
  return wallets.value.some(wallet => wallet.id === walletId && wallet.group_type !== 'System');
};

const handleTypeChange = async (tId, tabName) => {
  typeId.value = tId;
  mainTab.value = tabName;
  categoryId.value = null;
  partyName.value = '';
  categoryTab.value = 'list';

  if (tId === 4 || tId === 5) {
    try {
      subjects.value = await api.getLoanSubjects(tId === 4 ? 'debt' : 'receivable');
    } catch (e) {
      console.error(e);
    }
  }

  const liquid = wallets.value.filter(w => w.group_type !== 'System');
  const merchantSys = wallets.value.find(w => w.name.toLowerCase().includes('merchant') || w.name.toLowerCase().includes('external')) || wallets.value[0];
  const debtSys = wallets.value.find(w => w.name.toLowerCase().includes('hutang')) || merchantSys;
  const recSys = wallets.value.find(w => w.name.toLowerCase().includes('piutang')) || merchantSys;
  const lastWallets = getLastWallets(tId);
  const lastLiquidId = isAvailableWallet(lastWallets.liquid) ? lastWallets.liquid : null;
  const lastSourceId = isAvailableWallet(lastWallets.source) ? lastWallets.source : null;
  const lastDestinationId = isAvailableWallet(lastWallets.destination) ? lastWallets.destination : null;

  if (tId === 2) {
    if (lastLiquidId) sourceWalletId.value = lastLiquidId;
    else if (liquid.length > 0) sourceWalletId.value = liquid[0].id;
    if (merchantSys) destWalletId.value = merchantSys.id;
  } else if (tId === 1) {
    if (merchantSys) sourceWalletId.value = merchantSys.id;
    if (lastLiquidId) destWalletId.value = lastLiquidId;
    else if (liquid.length > 0) destWalletId.value = liquid[0].id;
  } else if (tId === 3) {
    if (lastSourceId) sourceWalletId.value = lastSourceId;
    else if (liquid.length > 0) sourceWalletId.value = liquid[0].id;
    if (lastDestinationId && lastDestinationId !== sourceWalletId.value) destWalletId.value = lastDestinationId;
    else if (liquid.length > 1) destWalletId.value = liquid.find(wallet => wallet.id !== sourceWalletId.value)?.id;
  } else if (tId === 4) {
    if (debtSys) sourceWalletId.value = debtSys.id;
    if (lastLiquidId) destWalletId.value = lastLiquidId;
    else if (liquid.length > 0) destWalletId.value = liquid[0].id;
  } else if (tId === 5) {
    if (lastLiquidId) sourceWalletId.value = lastLiquidId;
    else if (liquid.length > 0) sourceWalletId.value = liquid[0].id;
    if (recSys) destWalletId.value = recSys.id;
  }

  const matchingCats = categories.value.filter(c => c.type_id === tId);
  if (matchingCats.length > 0) categoryId.value = matchingCats[0].id;
};

const applyDebtWalletDirection = (cat) => {
  if (!cat) return;
  const liquid = wallets.value.filter(w => w.group_type !== 'System');
  const debtSys = wallets.value.find(w => w.name.toLowerCase().includes('hutang'));
  const recSys = wallets.value.find(w => w.name.toLowerCase().includes('piutang'));
  const lastWallets = getLastWallets(typeId.value);
  const lastLiquid = liquid.find(wallet => wallet.id === lastWallets.liquid);
  const preferredLiquid = lastLiquid || liquid[0];

  if (cat.system_key === 'LOAN') {
    // Terima Hutang: uang masuk ke dompet liquid
    if (debtSys) sourceWalletId.value = debtSys.id;
    if (preferredLiquid) destWalletId.value = preferredLiquid.id;
  } else if (cat.system_key === 'DEBT_PAYMENT') {
    // Bayar Hutang: uang keluar dari dompet liquid
    if (preferredLiquid) sourceWalletId.value = preferredLiquid.id;
    if (debtSys) destWalletId.value = debtSys.id;
  } else if (cat.system_key === 'RECEIVABLE') {
    // Ngasih Piutang: uang keluar dari dompet liquid
    if (preferredLiquid) sourceWalletId.value = preferredLiquid.id;
    if (recSys) destWalletId.value = recSys.id;
  } else if (cat.system_key === 'RECEIVABLE_PAYMENT') {
    // Terima Bayar Piutang: uang masuk ke dompet liquid
    if (recSys) sourceWalletId.value = recSys.id;
    if (preferredLiquid) destWalletId.value = preferredLiquid.id;
  }
};

watch(categoryId, (newId) => {
  if (typeId.value === 4 || typeId.value === 5) {
    const cat = categories.value.find(c => c.id === newId);
    applyDebtWalletDirection(cat);
  }
});

const handleKeypad = (val) => {
  if (val === 'backspace') {
    if (amountStr.value.length <= 1) {
      amountStr.value = '0';
    } else {
      amountStr.value = amountStr.value.slice(0, -1);
    }
  } else {
    if (amountStr.value.length >= 12) return;
    if (val === '00' && amountStr.value.length >= 11) return;

    if (amountStr.value === '0') {
      amountStr.value = val;
    } else {
      amountStr.value += val;
    }
  }
};

const openWalletPicker = (mode) => {
  walletModalMode.value = mode;
  showWalletModal.value = true;
};

const selectWallet = (wId) => {
  if (walletModalMode.value === 'source') {
    sourceWalletId.value = wId;
  } else {
    destWalletId.value = wId;
  }
  showWalletModal.value = false;
};

const handleSubmit = async () => {
  const numAmount = parseFloat(amountStr.value || 0);
  if (!numAmount || numAmount <= 0) {
    errorMsg.value = 'Masukkan nominal transaksi yang valid';
    return;
  }
  if (!sourceWalletId.value || !destWalletId.value) {
    errorMsg.value = 'Pilih dompet terlebih dahulu';
    return;
  }

  loading.value = true;
  errorMsg.value = '';
  try {
    const payload = {
      date: date.value,
      type_id: typeId.value,
      category_id: categoryId.value || null,
      source_wallet_id: sourceWalletId.value,
      destination_wallet_id: destWalletId.value,
      amount: numAmount,
      subject: isDebtOrReceivable.value ? (partyName.value || '-') : (notes.value ? notes.value.slice(0, 30) : '-'),
      notes: notes.value
    };

    if (isDebtOrReceivable.value && (!partyName.value || partyName.value === '-')) {
      errorMsg.value = 'Nama pemberi/peminjam wajib diisi';
      return;
    }

    if (props.editTransaction) {
      await api.updateTransaction(props.editTransaction.id, payload);
      showToast('Transaksi berhasil diperbarui', 'success');
    } else {
      const result = await api.createTransaction(payload);
      showToast(result.offline ? 'Transaksi disimpan offline dan akan disinkronkan saat online' : 'Transaksi berhasil disimpan', 'success');
    }

    const sourceWallet = wallets.value.find(wallet => wallet.id === payload.source_wallet_id);
    const destinationWallet = wallets.value.find(wallet => wallet.id === payload.destination_wallet_id);
    const liquidWallet = sourceWallet?.group_type !== 'System' ? sourceWallet : destinationWallet;
    localStorage.setItem(`last_wallets_${payload.type_id}`, JSON.stringify({
      source: payload.source_wallet_id,
      destination: payload.destination_wallet_id,
      liquid: liquidWallet?.id || null
    }));

    emit('created');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    loading.value = false;
  }
};

const showDeleteConfirm = ref(false);

const triggerDelete = () => {
  showDeleteConfirm.value = true;
};

const confirmDelete = async () => {
  showDeleteConfirm.value = false;
  if (!props.editTransaction) return;

  loading.value = true;
  errorMsg.value = '';
  try {
    await api.deleteTransaction(props.editTransaction.id);
    showToast('Transaksi berhasil dihapus', 'success');
    emit('created');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    loading.value = false;
  }
};

const ocrLoading = ref(false);
const ocrFileInput = ref(null);

const triggerOcrUpload = () => {
  ocrFileInput.value.click();
};

const handleOcrFileChange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append('image', file);

  ocrLoading.value = true;
  showToast('Sedang mengunggah struk bukti...', 'info');

  try {
    const res = await api.uploadEvidence(formData);
    const uuid = res.evidence.uuid;
    pollOcrStatus(uuid);
  } catch (err) {
    showToast(err.message || 'Gagal mengunggah struk', 'error');
    ocrLoading.value = false;
  }
};

const pollOcrStatus = async (uuid) => {
  const interval = setInterval(async () => {
    try {
      const draft = await api.getEvidenceDraft(uuid);
      if (draft.status === 'READY') {
        clearInterval(interval);
        ocrLoading.value = false;

        const data = draft.resolved_data || {};
        if (data.amount) {
          amountStr.value = String(data.amount);
        }
        if (data.merchant) {
          notes.value = data.merchant;
        }
        if (data.date) {
          const formatted = data.date.slice(0, 16);
          date.value = formatted;
        }

        if (data.category_name) {
          const matchedCat = categories.value.find(c =>
            c.category_name.toLowerCase().includes(data.category_name.toLowerCase()) ||
            data.category_name.toLowerCase().includes(c.category_name.toLowerCase())
          );
          if (matchedCat) {
            categoryId.value = matchedCat.id;
          }
        }

        showToast('Struk berhasil dipindai secara otomatis!', 'success');
      } else if (draft.status === 'FAILED') {
        clearInterval(interval);
        ocrLoading.value = false;
        showToast(draft.error_message || 'Gagal menganalisis struk bukti', 'error');
      }
    } catch (err) {
      clearInterval(interval);
      ocrLoading.value = false;
      showToast(err.message || 'Terjadi kesalahan saat pemrosesan struk', 'error');
    }
  }, 2500);
};

onMounted(loadOptions);
</script>

<template>
  <div class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center" @click.self="$emit('close')">
    <div
      class="w-full max-w-md bg-white border-x border-slate-200 flex flex-col justify-between h-[100dvh] shadow-2xl relative z-10 overflow-hidden">

      <div
        class="page-header sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between shadow-xs shrink-0 gap-2">

        <div class="w-9 h-9 flex items-center justify-center shrink-0">
          <PhPencil v-if="editTransaction" :size="24" class="text-accent" />
        </div>

        <div class="flex items-center flex-1 py-0.5 min-w-0">
          <div class="flex items-center mx-auto w-full max-w-[320px]">
            <SketchTabs class="sketch-tabs--compact record-header-tabs" icon-only-inactive :model-value="typeId" :tabs="typeTabs"
              @update:model-value="id => handleTypeChange(id, TYPE_ITEMS.find(item => item.id === id)?.tab)" />
          </div>
        </div>

        <button type="button" @click="$emit('close')"
          class="shrink-0 w-9 h-9 text-accent flex items-center justify-center transition-colors" aria-label="Tutup">
          <component :is="resolveIcon('PhX')" :size="24" />
        </button>

      </div>

      <div
        class="flex-1 pb-0 px-0 space-y-3.5 overflow-y-auto no-scrollbar flex flex-col justify-between bg-slate-50">

        <SketchBox v-if="errorMsg"
          class="p-2.5 bg-rose-50 text-rose-500 text-xs font-semibold shrink-0 mx-4">
          {{ errorMsg }}
        </SketchBox>

        <div v-if="typeId === 3" class="p-4 shadow-xs space-y-3 shrink-0 mx-4">
          <div class="flex items-center justify-between">
            <span class="text-xs font-extrabold text-accent uppercase tracking-wider">Transfer Pindah Saldo</span>
            <SketchButton type="button" @click="swapWallets"
              class="px-2.5 py-1 bg-accent-light hover:opacity-90 text-accent flex items-center gap-1">
              <PhSwap :size="32" />
            </SketchButton>
          </div>

          <div class="flex items-center gap-2">
            <button type="button" @click="openWalletPicker('source')"
              class="flex-1 p-3 flex flex-col items-center transition-colors relative min-h-[145px]">
              <span class="absolute top-2.5 left-3 text-[9px] font-black text-slate-400 uppercase">Dari</span>

              <div class="mt-4 flex-1 flex items-center justify-center">
                <div class="w-24 h-24 flex items-center justify-center text-accent">
                  <component :is="resolveIcon(selectedSourceWallet?.icon)"
                    v-if="resolveIcon(selectedSourceWallet?.icon)" :size="72" />
                  <span v-else class="text-xl">{{ selectedSourceWallet?.icon || '💵' }}</span>
                </div>
              </div>

              <span class="text-xs font-bold text-slate-900 truncate mt-2 max-w-full px-1 text-center">
                {{ selectedSourceWallet?.name || 'Pilih' }}
              </span>
              <p class="text-[10px] text-accent font-semibold mt-0.5 truncate max-w-full px-1 text-center">
                Rp {{ Number(selectedSourceWallet?.balance || 0).toLocaleString('id-ID') }}
              </p>
            </button>

            <div class="flex items-center justify-center shrink-0 w-5 h-5 rounded-full text-slate-900">
              <component :is="resolveIcon('PhArrowRight')" :size="34" />
            </div>
            <button type="button" @click="openWalletPicker('dest')"
              class="flex-1 p-3 flex flex-col items-center transition-colors relative min-h-[145px]">
              <span class="absolute top-2.5 left-3 text-[9px] font-black text-slate-400 uppercase">Ke</span>

              <div class="mt-4 flex-1 flex items-center justify-center">
                <div class="w-24 h-24 flex items-center justify-center text-accent">
                  <component :is="resolveIcon(selectedDestWallet?.icon)" v-if="resolveIcon(selectedDestWallet?.icon)"
                    :size="72" />
                  <span v-else class="text-xl">{{ selectedDestWallet?.icon || '💳' }}</span>
                </div>
              </div>

              <span class="text-xs font-bold text-slate-900 truncate mt-2 max-w-full px-1 text-center">
                {{ selectedDestWallet?.name || 'Pilih' }}
              </span>
              <p class="text-[10px] text-accent font-semibold mt-0.5 truncate max-w-full px-1 text-center">
                Rp {{ Number(selectedDestWallet?.balance || 0).toLocaleString('id-ID') }}
              </p>
            </button>
          </div>
        </div>

        <div v-else class="flex-1 flex flex-col min-h-0 space-y-2">

          <div v-if="typeId !== 4 && typeId !== 5" class="flex justify-center shrink-0">
            <SketchTabs v-model="categoryTab" class="w-56" :tabs="[
              { value: 'list', label: 'Kategori' },
              { value: 'settings', label: 'Pengaturan' }
            ]" />
          </div>

          <!-- LIST VIEW -->
          <div v-if="categoryTab === 'list'" key="list" class="flex-1 flex flex-col min-h-0 space-y-1.5">
              <SketchBox v-if="filteredCategories.length === 0"
                class="p-4 bg-white text-center text-xs text-slate-400 mx-4">
                Belum ada kategori.
              </SketchBox>

              <div v-else class="grid grid-cols-4 gap-2 overflow-y-auto no-scrollbar flex-1 px-4 py-1 content-start">
                <SketchBox v-for="c in filteredCategories" :key="c.id" @click="categoryId = c.id" :class="[
                  'p-2.5 text-center flex flex-col items-center justify-center gap-1 transition-all active:scale-95 min-h-[68px]',
                  categoryId === c.id
                    ? 'bg-accent-light/90 text-accent'
                    : 'bg-transparent'
                ]" :style="categoryId === c.id ? { '--r-box-border-color': '#4f46e5' } : null">
                  <span class="text-xl shrink-0 flex items-center justify-center">
                    <component :is="resolveIcon(c.icon)" v-if="resolveIcon(c.icon)" :size="22" />
                    <span v-else aria-hidden="true"></span>
                  </span>
                  <span class="text-[10px] truncate leading-tight w-full">{{ c.category_name }}</span>
                </SketchBox>
              </div>
            </div>

            <div v-else key="settings" class="flex-1 flex flex-col min-h-0 space-y-1.5">
              <div class="px-4 py-1 shrink-0">
                <SketchButton type="button" @click="showAddCategorySheet = true"
                  class="w-full py-2.5 bg-accent text-white uppercase tracking-wider flex items-center justify-center gap-1.5">
                  <span>+ Tambah Kategori Baru</span>
                </SketchButton>
              </div>

              <div class="flex-1 overflow-y-auto space-y-1.5 px-4 no-scrollbar">
                <SketchBox v-for="(c, idx) in filteredCategories" :key="c.id" draggable="true" @dragstart="dragStart(idx)"
                  @dragover.prevent="dragOverItem(idx, $event)" @dragend="dragEnd" @click="openEditCategory(c)" :class="[
                    'flex items-center justify-between p-2.5 bg-white cursor-pointer',
                    draggedIdx === idx ? 'opacity-40 scale-[0.98]' : ''
                  ]">
                  <div class="flex items-center gap-2.5 flex-1 min-w-0">
                    <span class="text-base shrink-0 flex items-center justify-center">
                      <component :is="resolveIcon(c.icon)" v-if="resolveIcon(c.icon)" :size="18"
                        class="text-slate-700" />
                      <span v-else aria-hidden="true"></span>
                    </span>
                    <span class="text-xs font-bold text-slate-800 truncate">{{ c.category_name }}</span>
                  </div>
                  <span @click.stop
                    class="text-slate-400 cursor-grab active:cursor-grabbing font-black text-xs select-none p-1.5 hover:text-slate-600 transition-colors">☰</span>
                </SketchBox>
              </div>
            </div>
        </div>

        <div class="shrink-0">
          <SketchCard class="bg-white p-4 pb-6 space-y-2.5 shadow-[0_-4px_20px_rgba(0,0,0,0.03)]">

          <div class="flex items-center justify-between border-b border-slate-100 pb-2 px-3 gap-2">

            <template v-if="!isNotesFocused && typeId !== 3">
              <SketchButton type="button"
                @click="openWalletPicker(isDebtOrReceivable ? debtWalletMode : (typeId === 1 ? 'dest' : 'source'))"
                class="h-[38px] px-2 bg-accent-light hover:opacity-90 text-slate-800 flex items-center gap-1 shrink-0 max-w-[110px]">
                <span class="text-xs shrink-0 flex items-center justify-center">
                  <component
                    :is="resolveIcon((isDebtOrReceivable ? selectedDebtWallet : (typeId === 1 ? selectedDestWallet : selectedSourceWallet))?.icon)"
                    v-if="resolveIcon((isDebtOrReceivable ? selectedDebtWallet : (typeId === 1 ? selectedDestWallet : selectedSourceWallet))?.icon)"
                    :size="16" />
                  <span v-else>{{ (isDebtOrReceivable ? selectedDebtWallet : (typeId === 1 ? selectedDestWallet :
                    selectedSourceWallet))?.icon ||
                    '💵' }}</span>
                </span>
                <span class="truncate text-[11px]">{{ (isDebtOrReceivable ? selectedDebtWallet : (typeId === 1 ?
                  selectedDestWallet : selectedSourceWallet))?.name || 'Dompet' }}</span>
                <span class="text-[9px] text-accent shrink-0">▾</span>
              </SketchButton>
            </template>

            <div :class="[isNotesFocused || typeId === 3 ? 'w-full' : 'flex-1 min-w-0']"
              class="transition-all space-y-2">
              <div v-if="isDebtOrReceivable" class="w-full">
                <SketchInput v-model="partyName" type="text" list="subject-list"
                  :placeholder="typeId === 4 ? 'Nama Pemberi Hutang' : 'Nama Peminjam'"
                  class="w-full h-[38px] truncate" />
                <datalist id="subject-list">
                  <option v-for="s in subjects" :key="s" :value="s" />
                </datalist>
              </div>

              <div v-if="isNotesFocused" class="space-y-1.5">
                <SketchInput v-model="notes" @blur="isNotesFocused = false" :lines="3" placeholder="Catatan..."
                  class="w-full leading-relaxed" />
                <div class="flex items-center justify-between">
                  <span class="text-[10px] text-slate-400 font-bold">Catatan Transaksi</span>
                  <SketchButton @mousedown.prevent="isNotesFocused = false" class="px-2.5 py-1 bg-accent text-white">
                    Selesai
                  </SketchButton>
                </div>
              </div>

              <SketchInput v-else v-model="notes" @focus="isNotesFocused = true" type="text" placeholder="Catatan..."
                class="w-full h-[38px] truncate" />
            </div>

            <div v-if="!isNotesFocused" class="flex items-baseline gap-1 shrink-0 pl-1">
              <span class="text-xs font-black text-slate-400">Rp</span>
              <span class="text-xl font-black text-slate-900 tracking-tight">{{ Number(amountStr ||
                0).toLocaleString('id-ID')
                }}</span>
            </div>

          </div>

          <div class="mx-3 flex items-center gap-1.5">

            <SketchButton type="button" @click="showDateModal = true"
              class="flex-1 py-2 px-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center gap-1 min-w-0"
              title="Pilih Tanggal Transaksi">
              <PhCalendarDots :size="16" class="shrink-0" />
              <span class="truncate">{{ formattedDateLabel }}</span>
            </SketchButton>

            <!-- Scan Struk (AI) -->
            <SketchButton type="button" @click="triggerOcrUpload" :disabled="ocrLoading"
              class="flex-1 py-2 px-2.5 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 flex items-center justify-center gap-1.5 min-w-0"
              title="Scan Struk / Bukti Transaksi dengan AI">
              <PhCamera :size="16" class="shrink-0" />
              <span class="truncate">{{ ocrLoading ? 'Scanning...' : 'Scan Struk' }}</span>
            </SketchButton>
            <input type="file" ref="ocrFileInput" class="hidden" accept="image/*" @change="handleOcrFileChange" />

            <SketchButton type="button" @click="showKeypad = !showKeypad" :class="[
              'h-[36px] w-[36px] flex items-center justify-center shrink-0',
              showKeypad
                ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                : 'bg-accent-light text-accent'
            ]" :title="showKeypad ? 'Sembunyikan Papan Ketik' : 'Tampilkan Papan Ketik'">
              <PhKeyboard :size="18" />
            </SketchButton>

            <SketchButton type="button" @click="handleSubmit" :disabled="loading"
              class="flex-1 py-2 px-3 bg-accent text-white uppercase tracking-wider flex items-center justify-center gap-1.5 min-w-0">
              <PhFloppyDisk :size="16" class="shrink-0" />
              <span class="truncate">{{ loading ? '...' : 'Simpan' }}</span>
            </SketchButton>

          </div>

          <div v-show="showKeypad" class="pt-1">
            <Keypad @key="handleKeypad" />
          </div>
          </SketchCard>
        </div>
      </div>
    </div>

    <Calendar v-if="showDateModal" v-model="date" :allow-future="false" :show-time="true"
      @close="showDateModal = false" />

    <Teleport to="body">
      <div v-if="showWalletModal"
        class="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        @click.self="showWalletModal = false">
        <SketchBox
          class="w-full max-w-xs bg-white p-4 space-y-3 relative z-[101]">
          <h3 class="text-xs font-extrabold text-slate-900 uppercase tracking-wider">Pilih Dompet {{ walletModalMode ===
            'source' ? 'Asal' : 'Tujuan' }}</h3>

          <div class="space-y-1.5 max-h-56 overflow-y-auto">
            <SketchButton v-for="w in liquidWallets" :key="w.id" @click="selectWallet(w.id)"
              class="w-full p-2.5 flex items-center justify-between hover:bg-slate-50 text-left">
              <div class="flex items-center gap-2.5">
                <span class="shrink-0 flex items-center justify-center text-slate-500 w-4 h-4">
                  <component :is="resolveIcon(w.icon)" v-if="resolveIcon(w.icon)" :size="16" />
                  <span v-else aria-hidden="true"></span>
                </span>
                <span class="text-xs font-bold text-slate-900">{{ w.name }}</span>
              </div>
              <span class="text-xs font-bold text-accent">Rp {{ Number(w.balance).toLocaleString('id-ID') }}</span>
            </SketchButton>
          </div>

          <SketchButton @click="showWalletModal = false"
            class="w-full py-2 bg-slate-100 text-slate-600 font-bold text-xs">Batal</SketchButton>
        </SketchBox>
      </div>
    </Teleport>

    <ConfirmDeleteModal
      v-model:show="showDeleteConfirm"
      title="Konfirmasi Hapus"
      message="Apakah Anda yakin ingin menghapus transaksi ini?"
      confirm-text="Ya, Hapus"
      cancel-text="Batal"
      @confirm="confirmDelete"
      @cancel="showDeleteConfirm = false"
    />

    <Teleport to="body">
      <div v-if="showAddCategorySheet"
        class="fixed inset-0 z-[105] bg-slate-50 flex flex-col w-full max-w-md mx-auto shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-250">
        <div
          class="page-header sticky top-0 z-50 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between shadow-xs shrink-0">
          <button @click="showAddCategorySheet = false"
            class="p-1 rounded-full text-accent text-xs font-bold flex items-center gap-1">
            <PhArrowLeft :size="24" />
          </button>
          <h3 class="page-header-title text-xs font-black text-slate-900 uppercase tracking-wider">Tambah Kategori</h3>
          <div class="w-12"></div>
        </div>

        <div class="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar pb-20">
          <div class="space-y-1.5">
            <label class="text-[9px] font-black text-slate-400 uppercase tracking-wider block">Nama Kategori</label>
            <SketchInput v-model="newCatName" type="text" placeholder="Nama Kategori (cth: Belanja)"
              class="w-full" />
          </div>

          <div class="space-y-1.5 flex-1 flex flex-col min-h-0">
            <label class="text-[9px] font-black text-slate-400 uppercase tracking-wider block">Pilih Icon</label>
            <SketchBox class="flex-1 overflow-y-auto p-3 bg-white space-y-4 no-scrollbar">
              <div v-for="g in ICON_GROUPS" :key="g.group" class="space-y-1.5">
                <span class="text-[9px] font-black text-slate-400 uppercase tracking-wider block px-1">{{ g.group
                }}</span>
                <div class="grid grid-cols-4 gap-2">
                  <SketchBox v-for="ico in g.icons" :key="ico.name" @click="newCatIcon = ico.name"
                    class="aspect-square flex items-center justify-center transition-all hover:bg-slate-100 shrink-0"
                    :class="newCatIcon === ico.name ? 'bg-accent-light text-accent ring-2 ring-accent' : 'text-slate-600 bg-slate-50/50'"
                    :title="ico.label">
                    <component :is="resolveIcon(ico.name)" :size="28" />
                  </SketchBox>
                </div>
              </div>
            </SketchBox>
          </div>
        </div>

        <div class="p-4 bg-white border-t border-slate-200 shrink-0">
          <SketchButton @click="handleAddCategory"
            class="w-full py-3 bg-accent text-white uppercase tracking-wider">
            Simpan Kategori
          </SketchButton>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div v-if="showEditCategorySheet"
        class="fixed inset-0 z-[105] bg-slate-50 flex flex-col w-full max-w-md mx-auto shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-250">
        <div
          class="page-header sticky top-0 z-50 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between shadow-xs shrink-0">
          <button @click="showEditCategorySheet = false"
            class="p-1 rounded-full text-accent text-xs font-bold flex items-center gap-1">
            <PhArrowLeft :size="24" />
          </button>
          <h3 class="page-header-title text-xs font-black text-slate-900 uppercase tracking-wider">Ubah Kategori</h3>
          <button @click="handleDeleteCategory"
            class="text-xs font-extrabold text-rose-500 hover:text-rose-700">Hapus</button>
        </div>

        <div class="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar pb-20">
          <div class="space-y-1.5">
            <label class="text-[9px] font-black text-slate-400 uppercase tracking-wider block">Nama Kategori</label>
            <SketchInput v-model="editCatName" type="text" placeholder="Nama Kategori (cth: Belanja)"
              class="w-full" />
          </div>

          <div class="space-y-1.5 flex-1 flex flex-col min-h-0">
            <label class="text-[9px] font-black text-slate-400 uppercase tracking-wider block">Pilih Icon</label>
            <SketchBox class="flex-1 overflow-y-auto p-3 bg-white space-y-4 no-scrollbar">
              <div v-for="g in ICON_GROUPS" :key="g.group" class="space-y-1.5">
                <span class="text-[9px] font-black text-slate-400 uppercase tracking-wider block px-1">{{ g.group
                }}</span>
                <div class="grid grid-cols-4 gap-2">
                  <SketchBox v-for="ico in g.icons" :key="ico.name" @click="editCatIcon = ico.name"
                    class="aspect-square flex items-center justify-center transition-all hover:bg-slate-100 shrink-0"
                    :class="editCatIcon === ico.name ? 'bg-accent-light text-accent ring-2 ring-accent' : 'text-slate-600 bg-slate-50/50'"
                    :title="ico.label">
                    <component :is="resolveIcon(ico.name)" :size="28" />
                  </SketchBox>
                </div>
              </div>
            </SketchBox>
          </div>
        </div>

        <div class="p-4 bg-white border-t border-slate-200 shrink-0">
          <SketchButton @click="handleUpdateCategory"
            class="w-full py-3 bg-accent text-white uppercase tracking-wider">
            Simpan Perubahan
          </SketchButton>
        </div>
      </div>
    </Teleport>

  </div>
</template>
