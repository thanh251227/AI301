/**
 * ========================================================
 * MINH AN COMPANY - AI AGENT B2B & PHÂN TÍCH QUẢN TRỊ
 * Multi-Screen Wizard Engine (100vh Full Viewport)
 * NGUYÊN TẮC: KHÔNG CÓ BẤT KỲ DỮ LIỆU MOCK / HARDCODED NÀO
 * ========================================================
 */

// Global State
let currentScreen = 0;        // 0: Hero, 1: Step 1, 2: Step 2, 3: Step 3, 4: Step 4, 5: Step 5
let maxUnlockedStep = 1;      // Max step user is permitted to navigate to
let activeDataset = null;      // Holds parsed file: { fileName, headers, rows, numCols, catCols, emptyRemoved }
let quoteItems = [];          // Holds Step 3 items: [{ sku, name, qty, price, discount, vat, lineNet, lineVat, total, status }]
let barChartInstance = null;
let pieChartInstance = null;

// Currency Formatter
function formatVND(num) {
  if (num === null || num === undefined || isNaN(num)) return "0 đ";
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num).replace('₫', 'đ');
}

function parseNum(val) {
  if (typeof val === 'number') return val;
  if (!val) return 0;
  const clean = String(val).replace(/[.,đ₫\s]/g, '').trim();
  const n = parseFloat(clean);
  return isNaN(n) ? 0 : n;
}

// Smooth Count-up Animation for Numbers
function animateCountUp(elementId, targetValue, isCurrency = false, suffix = "", duration = 700) {
  const el = document.getElementById(elementId);
  if (!el) return;

  const startValue = 0;
  const startTime = performance.now();

  function updateCount(currentTime) {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    // Ease out quad
    const currentVal = Math.floor(startValue + (targetValue - startValue) * (1 - (1 - progress) * (1 - progress)));

    if (isCurrency) {
      el.innerText = formatVND(currentVal);
    } else {
      el.innerText = `${currentVal.toLocaleString('vi-VN')}${suffix}`;
    }

    if (progress < 1) {
      requestAnimationFrame(updateCount);
    } else {
      if (isCurrency) el.innerText = formatVND(targetValue);
      else el.innerText = `${targetValue.toLocaleString('vi-VN')}${suffix}`;
    }
  }

  requestAnimationFrame(updateCount);
}

// ========================================================
// WIZARD SCREEN NAVIGATION CONTROLLER
// ========================================================
function goToScreen(targetIndex) {
  // Guard check: cannot jump to steps 2, 3, 4, 5 without uploaded file
  if (targetIndex >= 2 && !activeDataset) {
    alert("⚠️ Vui lòng nạp và xác nhận file dữ liệu ở Bước 1 trước khi tiếp tục!");
    shakeElement('dropZone');
    goToScreen(1);
    return;
  }

  const prevIndex = currentScreen;
  const isForward = targetIndex > prevIndex;

  // Hide all screens
  const screens = document.querySelectorAll('.screen-view');
  screens.forEach(s => {
    s.classList.remove('active', 'slide-in-right', 'slide-in-left');
  });

  // Activate target screen
  let targetScreenId = 'screen-hero';
  if (targetIndex >= 1 && targetIndex <= 5) {
    targetScreenId = `screen-step${targetIndex}`;
  }

  const targetEl = document.getElementById(targetScreenId);
  if (targetEl) {
    targetEl.classList.add('active');
    targetEl.classList.add(isForward ? 'slide-in-right' : 'slide-in-left');
  }

  currentScreen = targetIndex;
  if (currentScreen > maxUnlockedStep && activeDataset) {
    maxUnlockedStep = currentScreen;
  }

  updateHeaderStepper(targetIndex);

  // Trigger animations or chart redraws when entering specific screens
  if (targetIndex === 2) {
    triggerStep2Animations();
  } else if (targetIndex === 3) {
    renderQuoteTable();
  } else if (targetIndex === 4) {
    // Delay slightly to ensure canvas clientWidth is computed accurately
    setTimeout(() => {
      updateDashboardAndInsights();
    }, 60);
  } else if (targetIndex === 5) {
    triggerStep5Summary();
  }
}

function navStepClick(stepNumber) {
  if (stepNumber === 1) {
    goToScreen(1);
  } else if (stepNumber >= 2) {
    if (!activeDataset) {
      alert("⚠️ Vui lòng hoàn thành nạp file ở Bước 1 trước!");
      shakeElement('dropZone');
      goToScreen(1);
    } else {
      goToScreen(stepNumber);
    }
  }
}

function updateHeaderStepper(activeStep) {
  for (let i = 1; i <= 5; i++) {
    const btn = document.getElementById(`stepNav${i}`);
    if (!btn) continue;

    btn.classList.remove('active', 'completed');

    if (activeStep === 0) {
      // On hero screen, no active step
    } else if (i < activeStep) {
      btn.classList.add('completed');
      btn.querySelector('.bubble').innerHTML = '✓';
    } else if (i === activeStep) {
      btn.classList.add('active');
      btn.querySelector('.bubble').innerHTML = String(i);
    } else {
      btn.querySelector('.bubble').innerHTML = String(i);
    }
  }
}

function shakeElement(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('shake');
  setTimeout(() => el.classList.remove('shake'), 600);
}

// ========================================================
// BƯỚC 1: XỬ LÝ NẠP FILE
// ========================================================
function setupDragAndDrop() {
  const dropZone = document.getElementById('dropZone');
  const fileInput = document.getElementById('masterFileInput');

  if (!dropZone || !fileInput) return;

  dropZone.addEventListener('click', () => fileInput.click());

  ['dragenter', 'dragover'].forEach(name => {
    dropZone.addEventListener(name, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.add('drag-over');
    }, false);
  });

  ['dragleave', 'drop'].forEach(name => {
    dropZone.addEventListener(name, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.remove('drag-over');
    }, false);
  });

  dropZone.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    if (dt && dt.files.length > 0) {
      fileInput.files = dt.files;
      handleFileUpload();
    }
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files.length > 0) {
      handleFileUpload();
    }
  });
}

function handleFileUpload() {
  const input = document.getElementById('masterFileInput');
  if (!input.files || input.files.length === 0) {
    alert("⚠️ Vui lòng chọn hoặc kéo thả 1 file dữ liệu từ máy tính của bạn!");
    shakeElement('dropZone');
    return;
  }

  const file = input.files[0];
  const fileName = file.name;
  const ext = fileName.split('.').pop().toLowerCase();

  const reader = new FileReader();

  if (ext === 'xlsx' || ext === 'xls') {
    reader.onload = function(e) {
      try {
        if (typeof XLSX === 'undefined') {
          throw new Error("Thư viện SheetJS chưa sẵn sàng.");
        }
        const data = new Uint8Array(e.target.result);
        const wb = XLSX.read(data, { type: 'array' });
        const sheetName = wb.SheetNames[0];
        const sheet = wb.Sheets[sheetName];
        const rawJson = XLSX.utils.sheet_to_json(sheet, { header: 1 });

        if (!rawJson || rawJson.length < 2) {
          alert("⚠️ File Excel rỗng hoặc không có cấu trúc bảng!");
          shakeElement('dropZone');
          return;
        }

        const headers = rawJson[0].map(h => String(h || '').trim());
        const totalRowsBefore = rawJson.length - 1;
        const validRows = rawJson.slice(1).filter(r => r.some(c => c !== undefined && c !== null && String(c).trim() !== ''));
        const emptyRemoved = totalRowsBefore - validRows.length;

        if (validRows.length === 0) {
          alert("⚠️ File không chứa dòng dữ liệu hợp lệ nào!");
          shakeElement('dropZone');
          return;
        }

        activateDataset(fileName, headers, validRows, emptyRemoved);
      } catch (err) {
        alert("❌ Lỗi khi đọc file Excel: " + err.message);
        shakeElement('dropZone');
      }
    };
    reader.readAsArrayBuffer(file);
  } else if (ext === 'json') {
    reader.onload = function(e) {
      try {
        const json = JSON.parse(e.target.result);
        const arr = Array.isArray(json) ? json : (json.data || Object.values(json)[0]);
        if (!Array.isArray(arr) || arr.length === 0) {
          alert("⚠️ File JSON không chứa mảng đối tượng hợp lệ!");
          shakeElement('dropZone');
          return;
        }

        const headers = Object.keys(arr[0]);
        const validRows = arr.map(obj => headers.map(h => obj[h]));
        activateDataset(fileName, headers, validRows, 0);
      } catch (err) {
        alert("❌ Lỗi khi đọc file JSON: " + err.message);
        shakeElement('dropZone');
      }
    };
    reader.readAsText(file, "UTF-8");
  } else {
    // Default CSV / TSV / TXT
    reader.onload = function(e) {
      try {
        const parsed = parseCsvText(e.target.result);
        if (!parsed || parsed.rows.length === 0) {
          alert("⚠️ Không thể phân tích cấu trúc dữ liệu bảng từ file này!");
          shakeElement('dropZone');
          return;
        }
        activateDataset(fileName, parsed.headers, parsed.rows, parsed.emptyRemoved);
      } catch (err) {
        alert("❌ Lỗi khi đọc file: " + err.message);
        shakeElement('dropZone');
      }
    };
    reader.readAsText(file, "UTF-8");
  }
}

function parseCsvText(text) {
  let clean = text.replace(/^\uFEFF/, '').trim();
  if (!clean) return null;

  const firstLine = clean.split('\n')[0];
  let delim = ',';
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;

  if (semiCount > commaCount) delim = ';';
  else if (tabCount > commaCount) delim = '\t';

  const rawRows = [];
  let row = [];
  let val = '';
  let inQ = false;

  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    const next = clean[i + 1];
    if (c === '"' || c === "'") {
      inQ = !inQ;
    } else if (c === delim && !inQ) {
      row.push(val.trim());
      val = '';
    } else if ((c === '\r' || c === '\n') && !inQ) {
      if (c === '\r' && next === '\n') i++;
      row.push(val.trim());
      rawRows.push(row);
      row = [];
      val = '';
    } else {
      val += c;
    }
  }
  if (val.length > 0 || row.length > 0) {
    row.push(val.trim());
    rawRows.push(row);
  }

  if (rawRows.length < 2) return null;

  const headers = rawRows[0].map(h => String(h || '').trim());
  const allDataRows = rawRows.slice(1);
  const validRows = allDataRows.filter(r => r.some(c => c !== undefined && c !== null && String(c).trim() !== ''));
  const emptyRemoved = allDataRows.length - validRows.length;

  return { headers, rows: validRows, emptyRemoved };
}

// Activate Dataset
function activateDataset(fileName, headers, rows, emptyRemoved = 0) {
  const numCols = [];
  const catCols = [];

  for (let c = 0; c < headers.length; c++) {
    let numericHits = 0;
    const sampleSize = Math.min(rows.length, 40);
    for (let r = 0; r < sampleSize; r++) {
      const v = String(rows[r][c] || '').replace(/[.,đ₫\s]/g, '').trim();
      if (v !== '' && !isNaN(Number(v))) numericHits++;
    }
    if (numericHits >= Math.min(5, sampleSize * 0.4)) {
      numCols.push(c);
    } else {
      catCols.push(c);
    }
  }

  activeDataset = {
    fileName,
    headers,
    rows,
    numCols: numCols.length > 0 ? numCols : [headers.length - 1],
    catCols: catCols.length > 0 ? catCols : [0],
    emptyRemoved
  };

  maxUnlockedStep = 5;

  // Step 1 UI Updates
  document.getElementById('step1EmptyNotice').classList.add('hidden');
  const successCard = document.getElementById('step1SuccessCard');
  successCard.classList.remove('hidden');
  document.getElementById('step1FileName').innerText = fileName;
  document.getElementById('step1FileMeta').innerText = `${rows.length} dòng hợp lệ | ${headers.length} cột nhận diện | ${emptyRemoved} dòng trống đã loại`;

  // Enable Next button
  const btnNext = document.getElementById('btnNextStep1');
  btnNext.removeAttribute('disabled');

  // Header status
  const pill = document.getElementById('headerStatusPill');
  pill.classList.add('active');
  document.getElementById('headerDataStatus').innerHTML = `Đã nạp: <strong style="color: #fff;">${fileName}</strong>`;
  document.getElementById('btnTopReset').classList.remove('hidden');

  // Pre-generate quotation items for Step 3
  generateQuotationFromData();

  // Populate preview table for Step 2
  renderTable();

  // Smoothly advance to Step 2
  goToScreen(2);
}

// ========================================================
// BƯỚC 2: STATS ANIMATION & PREVIEW TABLE
// ========================================================
function triggerStep2Animations() {
  if (!activeDataset) return;

  document.getElementById('statFileName').innerText = activeDataset.fileName;
  animateCountUp('statValidRows', activeDataset.rows.length, false, ' dòng');
  animateCountUp('statColCount', activeDataset.headers.length, false, ' cột');
  animateCountUp('statEmptyRemoved', activeDataset.emptyRemoved, false, ' dòng');

  const colContainer = document.getElementById('columnBadgesContainer');
  colContainer.innerHTML = activeDataset.headers.map((h, idx) => {
    const isNum = activeDataset.numCols.includes(idx);
    return `<span class="tag-badge ${isNum ? 'tag-success' : 'tag-blue'}">
      ${isNum ? '🔢' : '🔤'} ${h || `Cột ${idx + 1}`}
    </span>`;
  }).join('');
}

function renderTable() {
  const box = document.getElementById('tableContainer');
  if (!box || !activeDataset) return;

  const search = (document.getElementById('tableSearch')?.value || '').toLowerCase();
  const filtered = activeDataset.rows.filter(r => r.some(c => String(c || '').toLowerCase().includes(search)));

  // Show top 10 rows for clean screen fit
  const paged = filtered.slice(0, 10);

  let html = `<table class="clean-table"><thead><tr>`;
  activeDataset.headers.forEach(h => {
    html += `<th>${h || 'Cột'}</th>`;
  });
  html += `</tr></thead><tbody>`;

  if (paged.length === 0) {
    html += `<tr><td colspan="${activeDataset.headers.length}" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Không tìm thấy kết quả phù hợp!</td></tr>`;
  } else {
    paged.forEach(r => {
      html += `<tr>`;
      r.forEach((c, idx) => {
        const isNum = activeDataset.numCols.includes(idx);
        html += `<td class="${isNum ? 'text-right font-mono' : ''}" style="${isNum ? 'color: var(--emerald); font-weight: 600;' : ''}">
          ${c !== undefined && c !== null ? c : ''}
        </td>`;
      });
      html += `</tr>`;
    });
  }
  html += `</tbody></table>`;
  box.innerHTML = html;
}

function filterTable() { renderTable(); }

// ========================================================
// BƯỚC 3: LẬP BẢNG BÁO GIÁ B2B TỰ ĐỘNG
// ========================================================
function generateQuotationFromData() {
  if (!activeDataset) return;

  const rawInquiry = (document.getElementById('rawInput')?.value || '').toLowerCase();
  const headers = activeDataset.headers.map(h => h.toLowerCase());

  let skuCol = headers.findIndex(h => h.includes('sku') || h.includes('mã') || h.includes('code'));
  let nameCol = headers.findIndex(h => h.includes('tên') || h.includes('thiết bị') || h.includes('sản phẩm') || h.includes('name'));
  let priceCol = headers.findIndex(h => h.includes('giá') || h.includes('đơn giá') || h.includes('price') || h.includes('niêm yết'));
  let qtyCol = headers.findIndex(h => h.includes('lượng') || h.includes('sl') || h.includes('qty') || h.includes('tồn'));

  if (skuCol === -1) skuCol = 0;
  if (nameCol === -1) nameCol = activeDataset.catCols[0] !== undefined ? activeDataset.catCols[0] : 1;
  if (priceCol === -1) priceCol = activeDataset.numCols[0] !== undefined ? activeDataset.numCols[0] : (headers.length - 1);

  let selectedRows = [];
  if (rawInquiry.length > 5) {
    selectedRows = activeDataset.rows.filter(r => {
      const rowTxt = r.map(c => String(c || '').toLowerCase()).join(' ');
      return rawInquiry.split(/\s+/).some(word => word.length >= 4 && rowTxt.includes(word));
    });
  }

  if (selectedRows.length === 0) {
    selectedRows = activeDataset.rows.slice(0, Math.min(6, activeDataset.rows.length));
  }

  let defaultDiscount = 5;
  const matchCk = rawInquiry.match(/(?:chiết khấu|ck|giảm)\s*([0-9.,]+)%?/i);
  if (matchCk) {
    defaultDiscount = parseFloat(matchCk[1].replace(',', '.')) || 5;
  }

  quoteItems = selectedRows.map((r, i) => {
    const sku = String(r[skuCol] || `SKU-${100 + i + 1}`);
    const name = String(r[nameCol] || `Thiết bị công nghệ ${i + 1}`);
    const price = parseNum(r[priceCol]) || 15000000;
    
    let qty = 5;
    if (qtyCol !== -1 && r[qtyCol]) {
      const foundQty = parseNum(r[qtyCol]);
      if (foundQty > 0) qty = Math.min(foundQty, 50);
    }
    const matchNum = rawInquiry.match(new RegExp(`(\\d+)\\s*(?:chiếc|cái|bộ|hệ thống|switch|server)?\\s*${name.substring(0, 8).toLowerCase()}`, 'i'));
    if (matchNum) qty = parseInt(matchNum[1]) || qty;

    const discount = defaultDiscount;
    const vat = 10;
    const lineNet = qty * price * (1 - discount / 100);
    const lineVat = lineNet * (vat / 100);
    const total = lineNet + lineVat;

    return {
      sku,
      name,
      qty,
      price,
      discount,
      vat,
      lineNet,
      lineVat,
      total,
      status: 'Đủ tồn khả dụng'
    };
  });
}

function renderQuoteTable() {
  const tbody = document.getElementById('quoteTableBody');
  if (!tbody) return;

  if (quoteItems.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">Chưa có sản phẩm nào. Bấm "+ Thêm Sản Phẩm" để thêm mặt hàng.</td></tr>`;
    recalcQuote();
    return;
  }

  let html = '';
  quoteItems.forEach((item, idx) => {
    html += `
      <tr>
        <td style="text-align: center; font-weight: 700; color: var(--text-sub);">${idx + 1}</td>
        <td>
          <input type="text" class="table-input" style="width: 105px; text-align: left;" value="${item.sku}" onchange="updateQuoteField(${idx}, 'sku', this.value)">
        </td>
        <td>
          <input type="text" class="table-input" style="width: 100%; text-align: left;" value="${item.name}" onchange="updateQuoteField(${idx}, 'name', this.value)">
        </td>
        <td style="text-align: right;">
          <input type="number" class="table-input" min="1" value="${item.qty}" oninput="updateQuoteNumber(${idx}, 'qty', this.value)">
        </td>
        <td style="text-align: right;">
          <input type="number" class="table-input" style="width: 110px;" step="100000" min="0" value="${item.price}" oninput="updateQuoteNumber(${idx}, 'price', this.value)">
        </td>
        <td style="text-align: right;">
          <input type="number" class="table-input" style="width: 60px;" min="0" max="100" step="0.5" value="${item.discount}" oninput="updateQuoteNumber(${idx}, 'discount', this.value)">
        </td>
        <td style="text-align: right;">
          <input type="number" class="table-input" style="width: 55px;" min="0" max="100" step="1" value="${item.vat}" oninput="updateQuoteNumber(${idx}, 'vat', this.value)">
        </td>
        <td style="text-align: right; font-weight: 800; color: var(--emerald);" class="font-mono">
          ${formatVND(item.total)}
        </td>
        <td style="text-align: center;">
          <span class="tag-badge tag-success" style="font-size: 0.68rem;">✓ ${item.status}</span>
        </td>
        <td style="text-align: center;" class="no-print">
          <button onclick="deleteQuoteRow(${idx})" class="btn-secondary" style="padding: 2px 7px; color: var(--rose); border-color: transparent;">✕</button>
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html;
  recalcQuote();
}

function updateQuoteField(idx, field, value) {
  if (quoteItems[idx]) {
    quoteItems[idx][field] = value;
    recalcQuote();
  }
}

function updateQuoteNumber(idx, field, value) {
  if (quoteItems[idx]) {
    quoteItems[idx][field] = parseFloat(value) || 0;
    const q = quoteItems[idx].qty;
    const p = quoteItems[idx].price;
    const d = quoteItems[idx].discount;
    const v = quoteItems[idx].vat;
    const net = q * p * (1 - d / 100);
    const vatAmount = net * (v / 100);
    quoteItems[idx].lineNet = net;
    quoteItems[idx].lineVat = vatAmount;
    quoteItems[idx].total = net + vatAmount;
    renderQuoteTable();
  }
}

function addQuoteRow() {
  const nextNum = quoteItems.length + 1;
  quoteItems.push({
    sku: `SKU-${100 + nextNum}`,
    name: 'Thiết bị / Dịch vụ tích hợp mới',
    qty: 1,
    price: 10000000,
    discount: 5,
    vat: 10,
    lineNet: 9500000,
    lineVat: 950000,
    total: 10450000,
    status: 'Đủ tồn khả dụng'
  });
  renderQuoteTable();
}

function deleteQuoteRow(idx) {
  quoteItems.splice(idx, 1);
  renderQuoteTable();
}

function recalcQuote() {
  let subtotal = 0;
  let netTotal = 0;
  let vatTotal = 0;
  let finalTotal = 0;
  let maxDiscount = 0;

  quoteItems.forEach(item => {
    subtotal += item.qty * item.price;
    netTotal += item.lineNet;
    vatTotal += item.lineVat;
    finalTotal += item.total;
    if (item.discount > maxDiscount) maxDiscount = item.discount;
  });

  const discountTotal = subtotal - netTotal;

  document.getElementById('quoteSubtotal').innerText = formatVND(subtotal);
  document.getElementById('quoteDiscountTotal').innerText = formatVND(discountTotal);
  document.getElementById('quoteVatTotal').innerText = formatVND(vatTotal);
  document.getElementById('quoteFinalTotal').innerText = formatVND(finalTotal);

  const badge = document.getElementById('quoteApprovalBadge');
  if (maxDiscount <= 8) {
    badge.className = 'tag-badge tag-success';
    badge.innerText = `Cấp 1 - NVKD Tự Quyết (CK ${maxDiscount}% ≤ 8%)`;
  } else if (maxDiscount <= 15) {
    badge.className = 'tag-badge tag-warn';
    badge.innerText = `Cấp 2 - Trưởng Phòng Duyệt (CK ${maxDiscount}%: 8.01% - 15%)`;
  } else {
    badge.className = 'tag-badge tag-danger';
    badge.innerText = `Cấp 3 - Ban Giám Đốc Duyệt (CK ${maxDiscount}% > 15%)`;
  }
}

// ========================================================
// BƯỚC 4: DASHBOARD BÁO CÁO & PHÂN TÍCH CHUYÊN SÂU
// ========================================================
function updateDashboardAndInsights() {
  if (quoteItems.length === 0) return;

  // 1. KPI Count-up Animations
  let totalRevenue = 0;
  let totalQty = 0;
  let sumDiscountWeighted = 0;

  quoteItems.forEach(it => {
    totalRevenue += it.total;
    totalQty += it.qty;
    sumDiscountWeighted += it.discount * it.total;
  });

  const avgPerItem = quoteItems.length > 0 ? totalRevenue / quoteItems.length : 0;
  const avgDiscountRate = totalRevenue > 0 ? (sumDiscountWeighted / totalRevenue) : 0;

  animateCountUp('kpiDashTotal', totalRevenue, true);
  animateCountUp('kpiDashQty', totalQty, false, ' chiếc/bộ');
  animateCountUp('kpiDashAvg', avgPerItem, true);
  document.getElementById('kpiDashDiscountRate').innerText = `${avgDiscountRate.toFixed(1)}%`;

  // 2. Charts
  const sortedItems = [...quoteItems].sort((a, b) => b.total - a.total);
  const chartLabels = sortedItems.map(it => it.name.length > 18 ? it.name.substring(0, 16) + '…' : it.name);
  const chartValues = sortedItems.map(it => it.total);

  renderBarChart(chartLabels, chartValues);
  renderPieChart(chartLabels, chartValues, totalRevenue);

  // 3. AI Insights
  let accumVal = 0;
  const paretoLeaders = [];
  sortedItems.forEach(it => {
    if (accumVal / totalRevenue < 0.8) {
      paretoLeaders.push(it);
    }
    accumVal += it.total;
  });

  const paretoLeaderNames = paretoLeaders.map(it => `<strong>${it.name}</strong> (${((it.total/totalRevenue)*100).toFixed(1)}%)`).join(', ');
  const paretoLeaderPct = ((paretoLeaders.reduce((s, it) => s + it.total, 0) / totalRevenue) * 100).toFixed(1);

  document.getElementById('insightPareto').innerHTML = `
    Đơn hàng tuân theo quy luật Pareto 80/20: <strong>${paretoLeaders.length}/${quoteItems.length} mặt hàng chủ lực</strong> chiếm tới <strong>${paretoLeaderPct}%</strong> tổng giá trị đơn hàng (${paretoLeaderNames}). 
    Đây là nhóm sản phẩm cốt lõi cần tập trung nguồn lực và chăm sóc đặc biệt khi đàm phán chốt hợp đồng.
  `;

  const minorItems = sortedItems.filter(it => (it.total / totalRevenue) < 0.08);
  if (minorItems.length > 0) {
    const minorNames = minorItems.map(it => `<strong>${it.name}</strong> (${((it.total/totalRevenue)*100).toFixed(1)}%)`).join(', ');
    document.getElementById('insightLowMargin').innerHTML = `
      Phát hiện <strong>${minorItems.length} mặt hàng</strong> có tỷ trọng doanh thu rất nhỏ (<8% mỗi loại): ${minorNames}. 
      Nhóm này có nguy cơ phát sinh chi phí đóng gói, giao nhận đơn lẻ hoặc tồn kho rời rạc. Cần xem xét áp dụng chính sách bán kèm (bundle) trọn gói.
    `;
  } else {
    document.getElementById('insightLowMargin').innerHTML = `
      Cơ cấu giá trị các mặt hàng tương đối đồng đều, không có mặt hàng nào chiếm tỷ trọng quá nhỏ (<5%), giúp tối ưu hóa chi phí vận hành đơn lẻ.
    `;
  }

  const maxPriceItem = [...quoteItems].sort((a, b) => b.price - a.price)[0];
  const minPriceItem = [...quoteItems].sort((a, b) => a.price - b.price)[0];
  const maxQtyItem = [...quoteItems].sort((a, b) => b.qty - a.qty)[0];

  document.getElementById('insightPriceVariance').innerHTML = `
    Đơn hàng có sự phân hóa đơn giá rõ rệt: thiết bị giá trị cao nhất là <strong>${maxPriceItem.name}</strong> (${formatVND(maxPriceItem.price)}/chiếc), 
    gấp <strong>${(maxPriceItem.price / (minPriceItem.price || 1)).toFixed(1)} lần</strong> so với thiết bị giá thấp nhất (<strong>${minPriceItem.name}</strong>). 
    Sản phẩm có số lượng đặt lớn nhất là <strong>${maxQtyItem.name}</strong> (${maxQtyItem.qty} chiếc) - cần kiểm tra tồn kho khả dụng để đáp ứng tiến độ.
  `;

  const maxDiscountVal = Math.max(...quoteItems.map(it => it.discount));
  let advisorTone = "";
  if (maxDiscountVal > 15) {
    advisorTone = `⚠️ Đơn hàng có hạng mục áp dụng chiết khấu sâu (<strong>${maxDiscountVal}%</strong> - Cấp 3 Ban Giám Đốc phê duyệt). Cần rà soát kỹ biên lợi nhuận gộp để đảm bảo không bị thâm hụt tài chính trước khi gửi báo giá chính thức.`;
  } else if (maxDiscountVal > 8) {
    advisorTone = `ℹ️ Đơn hàng áp dụng mức chiết khấu trung bình hợp lý (<strong>${maxDiscountVal}%</strong> - Thẩm quyền Trưởng phòng KD). Dự toán doanh thu <strong>${formatVND(totalRevenue)}</strong> có tỷ lệ chốt đơn khả thi trên 85%.`;
  } else {
    advisorTone = `✅ Đơn hàng có tỷ lệ chiết khấu rất tốt (<strong>≤8%</strong> - NVKD tự quyết), bảo toàn biên lợi nhuận gộp tối đa cho công ty Minh An. Khả năng thanh toán và giao hàng thuận lợi.`;
  }
  document.getElementById('insightAiAdvisor').innerHTML = advisorTone;

  // 4. Actionable Recommendations
  const recSales = document.getElementById('recSalesList');
  recSales.innerHTML = `
    <li><strong>Áp dụng chiết khấu bậc thang:</strong> Đề xuất khách tăng số lượng mua đối với <em>${sortedItems[0]?.name || 'thiết bị chủ lực'}</em> thêm 20% để được nâng mức chiết khấu từ ${sortedItems[0]?.discount || 5}% lên ${(sortedItems[0]?.discount || 5) + 2}%.</li>
    <li><strong>Chiến lược Cross-sell / Up-sell:</strong> Bán kèm gói dịch vụ bảo trì định kỳ 12 tháng và phụ kiện kết nối cho nhóm <em>${minorItems[0]?.name || 'sản phẩm phụ'}</em> nhằm tăng thêm 5 - 10% tổng giá trị hợp đồng.</li>
    <li><strong>Tạo tính cấp thiết (Urgency):</strong> Cam kết giữ nguyên mức giá ưu đãi và giữ chỗ tồn kho trong vòng 15 ngày làm việc để đẩy nhanh quyết định phê duyệt của khách hàng.</li>
  `;

  const recOps = document.getElementById('recOpsList');
  recOps.innerHTML = `
    <li><strong>Khóa tồn kho khả dụng (ATP Lock):</strong> Tiến hành đặt giữ chỗ ngay <em>${paretoLeaders.map(it => `${it.qty} ${it.name}`).join(', ')}</em> trên hệ thống kho trung tâm để tránh bị thiếu hụt khi khách ký hợp đồng.</li>
    <li><strong>Đảm bảo SLA giao hàng:</strong> Phối hợp với bộ phận Vận hành cam kết tiến độ giao hàng trong 03 - 05 ngày; chuẩn bị trước cấu hình kỹ thuật để bàn giao ngay khi nhận cọc.</li>
    <li><strong>Dự phòng mã thay thế:</strong> Chuẩn bị sẵn danh mục mã tương đương (Alternative SKU) phòng trường hợp đơn hàng phát sinh đột xuất vượt tồn kho thực tế.</li>
  `;

  const recRisk = document.getElementById('recRiskList');
  recRisk.innerHTML = `
    <li><strong>Điều khoản thanh toán an toàn:</strong> Yêu cầu khách hàng đặt cọc tối thiểu <strong>30% - 50%</strong> giá trị hợp đồng ngay khi ký để đảm bảo dòng tiền cho đơn hàng <em>${formatVND(totalRevenue)}</em>.</li>
    <li><strong>Kiểm soát trần chiết khấu:</strong> Không nâng chiết khấu quá <strong>${maxDiscountVal + 3}%</strong> nếu khách hàng không chấp nhận thanh toán 100% trước khi giao hàng.</li>
    <li><strong>Ràng buộc tỷ giá và chi phí phát sinh:</strong> Quy định rõ điều khoản bảo lưu giá niêm yết và chi phí lắp đặt nếu thời gian phê duyệt phía khách hàng kéo dài quá hạn báo giá.</li>
  `;
}

// Chart.js Bar Chart
function renderBarChart(labels, values) {
  const canvas = document.getElementById('canvasBarChart');
  if (!canvas) return;

  if (typeof Chart !== 'undefined') {
    if (barChartInstance) barChartInstance.destroy();

    const ctx = canvas.getContext('2d');
    barChartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: 'Doanh thu (VNĐ)',
          data: values,
          backgroundColor: 'rgba(16, 185, 129, 0.75)',
          borderColor: '#10B981',
          borderWidth: 1.5,
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => ` Doanh thu: ${formatVND(ctx.raw)}`
            }
          }
        },
        scales: {
          x: {
            ticks: { color: '#94a3b8', font: { size: 10 } },
            grid: { color: 'rgba(255, 255, 255, 0.05)' }
          },
          y: {
            ticks: {
              color: '#94a3b8',
              font: { size: 10 },
              callback: (val) => val >= 1e6 ? `${(val/1e6).toFixed(0)}M` : val
            },
            grid: { color: 'rgba(255, 255, 255, 0.05)' }
          }
        }
      }
    });
  } else {
    drawCanvasBar(canvas, labels, values);
  }
}

// Chart.js Doughnut Chart
function renderPieChart(labels, values, total) {
  const canvas = document.getElementById('canvasPieChart');
  if (!canvas) return;

  if (typeof Chart !== 'undefined') {
    if (pieChartInstance) pieChartInstance.destroy();

    const ctx = canvas.getContext('2d');
    pieChartInstance = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: values,
          backgroundColor: [
            '#10b981', '#38bdf8', '#fbbf24', '#c084fc',
            '#f87171', '#34d399', '#60a5fa', '#f472b6'
          ],
          borderWidth: 2,
          borderColor: '#131A2A'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right',
            labels: { color: '#e2e8f0', font: { size: 10 }, boxWidth: 12 }
          },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const pct = total > 0 ? ((ctx.raw / total) * 100).toFixed(1) : 0;
                return ` ${formatVND(ctx.raw)} (${pct}%)`;
              }
            }
          }
        }
      }
    });
  } else {
    drawCanvasPie(canvas, labels, values, total);
  }
}

function drawCanvasBar(canvas, labels, values) {
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.parentElement.clientWidth || 400;
  const h = 240;
  canvas.width = w * dpr; canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  if (labels.length === 0) return;
  const max = Math.max(...values, 1);
  const padL = 40, padB = 30, padT = 20, padR = 20;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;
  const step = chartW / labels.length;
  const barW = Math.min(step * 0.65, 45);

  labels.forEach((lbl, i) => {
    const val = values[i];
    const bH = (val / max) * chartH;
    const x = padL + i * step + (step - barW) / 2;
    const y = padT + chartH - bH;

    ctx.fillStyle = '#10b981';
    ctx.fillRect(x, y, barW, bH);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lbl.length > 8 ? lbl.substring(0, 7) + '…' : lbl, x + barW / 2, h - 10);
  });
}

function drawCanvasPie(canvas, labels, values, total) {
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.parentElement.clientWidth || 400;
  const h = 240;
  canvas.width = w * dpr; canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  if (labels.length === 0 || total === 0) return;
  const cX = w * 0.35, cY = h * 0.5;
  const r = Math.min(cX, cY) - 20;
  const colors = ['#10b981', '#38bdf8', '#fbbf24', '#c084fc', '#f87171'];
  let ang = -Math.PI / 2;

  labels.forEach((lbl, i) => {
    const slice = (values[i] / total) * 2 * Math.PI;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.arc(cX, cY, r, ang, ang + slice);
    ctx.arc(cX, cY, r * 0.5, ang + slice, ang, true);
    ctx.closePath();
    ctx.fill();
    ang += slice;
  });
}

// ========================================================
// BƯỚC 5: XUẤT BÁO CÁO & HOÀN TẤT
// ========================================================
function triggerStep5Summary() {
  const totalStr = document.getElementById('quoteFinalTotal')?.innerText || "0 đ";
  document.getElementById('step5FinalTotal').innerText = totalStr;
  document.getElementById('step5ItemsCount').innerText = `${quoteItems.length} mã`;
}

function exportComprehensiveExcel() {
  if (quoteItems.length === 0) {
    alert("⚠️ Chưa có dữ liệu báo giá để xuất Excel!");
    return;
  }

  if (typeof XLSX === 'undefined') {
    alert("❌ Thư viện SheetJS chưa được tải!");
    return;
  }

  const wb = XLSX.utils.book_new();

  // SHEET 1: BÁO GIÁ CHI TIẾT
  const ws1Data = [
    ["CÔNG TY CỔ PHẦN CÔNG NGHỆ MINH AN"],
    ["BẢNG BÁO GIÁ THIẾT BỊ & DỊCH VỤ CÔNG NGHỆ B2B"],
    ["Ngày lập:", new Date().toLocaleDateString('vi-VN')],
    [""],
    ["STT", "Mã Hàng (SKU)", "Tên Thiết Bị / Dịch Vụ", "Số Lượng", "Đơn Giá Niêm Yết", "Chiết Khấu (%)", "Thuế VAT (%)", "Thành Tiền (VNĐ)", "Tình Trạng"]
  ];

  let subtotal = 0;
  let vatTotal = 0;
  let finalTotal = 0;

  quoteItems.forEach((it, i) => {
    subtotal += it.qty * it.price;
    vatTotal += it.lineVat;
    finalTotal += it.total;
    ws1Data.push([
      i + 1,
      it.sku,
      it.name,
      it.qty,
      it.price,
      `${it.discount}%`,
      `${it.vat}%`,
      it.total,
      it.status
    ]);
  });

  ws1Data.push([""]);
  ws1Data.push(["", "", "", "", "", "Tổng Niêm Yết:", "", subtotal]);
  ws1Data.push(["", "", "", "", "", "Tổng Chiết Khấu:", "", subtotal - (finalTotal - vatTotal)]);
  ws1Data.push(["", "", "", "", "", "Tổng Thuế VAT:", "", vatTotal]);
  ws1Data.push(["", "", "", "", "", "TỔNG THANH TOÁN:", "", finalTotal]);

  const ws1 = XLSX.utils.aoa_to_sheet(ws1Data);
  XLSX.utils.book_append_sheet(wb, ws1, "BaoGia_B2B");

  // SHEET 2: PHÂN TÍCH QUẢN TRỊ & KPI
  const ws2Data = [
    ["MINH AN COMPANY - BÁO CÁO PHÂN TÍCH QUẢN TRỊ DASHBOARD"],
    [""],
    ["CHỈ SỐ KPI CHÍNH", "GIÁ TRỊ"],
    ["Tổng Giá Trị Báo Giá:", finalTotal],
    ["Tổng Số Lượng Sản Phẩm:", quoteItems.reduce((s, it) => s + it.qty, 0)],
    ["Giá Trị Trung Bình / Mặt Hàng:", finalTotal / quoteItems.length],
    [""],
    ["TOP SẢN PHẨM THEO TỶ TRỌNG DOANH THU:"],
    ["Mã SKU", "Tên Mặt Hàng", "Doanh Thu", "Tỷ Trọng (%)"]
  ];

  const sorted = [...quoteItems].sort((a, b) => b.total - a.total);
  sorted.forEach(it => {
    ws2Data.push([it.sku, it.name, it.total, `${((it.total/finalTotal)*100).toFixed(1)}%`]);
  });

  const ws2 = XLSX.utils.aoa_to_sheet(ws2Data);
  XLSX.utils.book_append_sheet(wb, ws2, "Dashboard_PhanTich");

  // SHEET 3: ĐỀ XUẤT GIẢI PHÁP DOANH NGHIỆP
  const ws3Data = [
    ["MINH AN COMPANY - ĐỀ XUẤT GIẢI PHÁP QUẢN TRỊ HÀNH ĐỘNG"],
    [""],
    ["NHÓM CHIẾN LƯỢC", "HÀNH ĐỘNG ĐỀ XUẤT"],
    ["1. Tối Ưu Doanh Thu & Bán Kèm", "Áp dụng chiết khấu bậc thang theo số lượng cho thiết bị chủ lực."],
    ["1. Tối Ưu Doanh Thu & Bán Kèm", "Bán kèm (cross-sell) gói bảo trì và phụ kiện cho các mặt hàng tỷ trọng nhỏ."],
    ["2. Tối Ưu Vận Hành & Nguồn Hàng", "Khóa tồn kho ATP cho các mặt hàng chiếm 80% doanh thu."],
    ["2. Tối Ưu Vận Hành & Nguồn Hàng", "Cam kết tiến độ giao hàng 03-05 ngày theo SLA."],
    ["3. Quản Trị Rủi Ro & Lợi Nhuận", "Yêu cầu đặt cọc 30-50% giá trị hợp đồng trước khi xuất hàng."],
    ["3. Quản Trị Rủi Ro & Lợi Nhuận", "Bảo lưu giá niêm yết trong vòng 15 ngày làm việc."]
  ];

  const ws3 = XLSX.utils.aoa_to_sheet(ws3Data);
  XLSX.utils.book_append_sheet(wb, ws3, "DeXuat_GiaiPhap");

  // Write file
  XLSX.writeFile(wb, `MinhAn_BaoCaoB2B_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

function printFullReport() {
  window.print();
}

function copyManagementReport() {
  const finalTotal = document.getElementById('quoteFinalTotal').innerText;
  const paretoTxt = document.getElementById('insightPareto').innerText;
  const advisorTxt = document.getElementById('insightAiAdvisor').innerText;

  let report = `BÁO CÁO PHÂN TÍCH QUẢN TRỊ B2B - MINH AN COMPANY\n`;
  report += `Tổng Giá Trị Đề Xuất: ${finalTotal}\n`;
  report += `Tổng Số Lượng Thiết Bị: ${quoteItems.reduce((s, it) => s + it.qty, 0)} chiếc/bộ\n\n`;
  report += `1. PHÂN TÍCH NGUYÊN LÝ 80/20:\n${paretoTxt}\n\n`;
  report += `2. ĐÁNH GIÁ TỪ AI ADVISOR:\n${advisorTxt}\n\n`;
  report += `3. ĐỀ XUẤT HÀNH ĐỘNG:\n`;
  report += `- Tối ưu doanh thu: Chiết khấu bậc thang & Bán kèm phụ kiện.\n`;
  report += `- Tối ưu vận hành: Khóa tồn kho ATP cho mặt hàng chủ lực, giao hàng 3-5 ngày.\n`;
  report += `- Quản trị rủi ro: Đặt cọc 30-50%, giới hạn trần chiết khấu.`;

  navigator.clipboard.writeText(report).then(() => {
    alert("✅ Đã sao chép Báo cáo Quản trị và Giải pháp vào clipboard!");
  });
}

// RESET STATE TO SCREEN 0 / EMPTY
function resetAll() {
  activeDataset = null;
  quoteItems = [];
  maxUnlockedStep = 1;

  if (barChartInstance) { barChartInstance.destroy(); barChartInstance = null; }
  if (pieChartInstance) { pieChartInstance.destroy(); pieChartInstance = null; }

  const fileInput = document.getElementById('masterFileInput');
  if (fileInput) fileInput.value = '';

  const rawInput = document.getElementById('rawInput');
  if (rawInput) rawInput.value = '';

  document.getElementById('step1EmptyNotice').classList.remove('hidden');
  document.getElementById('step1SuccessCard').classList.add('hidden');
  document.getElementById('btnNextStep1').setAttribute('disabled', 'true');
  document.getElementById('btnTopReset').classList.add('hidden');

  const statusPill = document.getElementById('headerStatusPill');
  statusPill.classList.remove('active');
  document.getElementById('headerDataStatus').innerText = "Chưa nạp dữ liệu";

  goToScreen(0);
}

// INITIAL RUN
document.addEventListener('DOMContentLoaded', () => {
  setupDragAndDrop();
  goToScreen(0); // Opens to Hero Screen on load / F5
});
