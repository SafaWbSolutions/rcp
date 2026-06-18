/**
 * PrintEngine — Handles all printing, calibration, offset controls,
 * manual duplex flow, PDF download, and calibration test page generation.
 *
 * DOM Dependencies (from index.html):
 *   #printArea, #calibrationPrintArea, #offsetX, #offsetY,
 *   #printerName, #savedPrinters, #savedStatus, #offsetDisplay,
 *   .offset-btn, #btnSaveCalibration, #btnPrintTestPage, #btnPrintVerify,
 *   #btnPrintFront, #btnFlipDone, #btnPrintBack,
 *   #btnPrintCard, #btnDownloadPDF,
 *   .print-step[data-step], #modalOverlay, #modalBody, #modalClose
 */

const PrintEngine = {

  /* ═══════════════════════════════════════════
   *  STATE
   * ═══════════════════════════════════════════ */
  calibration: {
    printers: {},
    activePrinter: ''
  },

  // Current offsets (mm)
  offsetX: 0,
  offsetY: 0,

  // Content holders set by PdfHandler or CardMaker before print
  frontContentHTML: '',
  backContentHTML: '',

  // Card dimensions in mm (defaults)
  cardWidth: 156,
  cardHeight: 113,

  // Month page dimensions
  monthWidth: 110,
  monthHeight: 154,

  /* ═══════════════════════════════════════════
   *  INIT
   * ═══════════════════════════════════════════ */
  init() {
    this.loadCalibration();
    this.bindOffsetButtons();
    this.bindCalibrationEvents();
    this.bindPrintFlowEvents();
    this.bindPrintCardButton();
    this.bindDownloadPDFButton();
    this.populateSavedPrinters();
    this.updateOffsetDisplay();
  },

  /* ═══════════════════════════════════════════
   *  CALIBRATION — localStorage Persistence
   * ═══════════════════════════════════════════ */
  loadCalibration() {
    try {
      const stored = localStorage.getItem('rcpCalibration');
      if (stored) {
        const data = JSON.parse(stored);
        this.calibration.printers = data.printers || {};
        this.calibration.activePrinter = data.activePrinter || '';

        // If an active printer exists, load its offsets
        if (this.calibration.activePrinter && this.calibration.printers[this.calibration.activePrinter]) {
          const profile = this.calibration.printers[this.calibration.activePrinter];
          this.offsetX = profile.offsetX || 0;
          this.offsetY = profile.offsetY || 0;

          const nameInput = document.getElementById('printerName');
          if (nameInput) nameInput.value = this.calibration.activePrinter;

          const oxInput = document.getElementById('offsetX');
          const oyInput = document.getElementById('offsetY');
          if (oxInput) oxInput.value = this.offsetX;
          if (oyInput) oyInput.value = this.offsetY;
        }
      }
    } catch (e) {
      console.warn('PrintEngine: Could not load calibration data', e);
    }
  },

  saveCalibration() {
    const nameInput = document.getElementById('printerName');
    const oxInput = document.getElementById('offsetX');
    const oyInput = document.getElementById('offsetY');

    const printerName = (nameInput ? nameInput.value.trim() : '') || 'Default Printer';
    const ox = parseFloat(oxInput ? oxInput.value : 0) || 0;
    const oy = parseFloat(oyInput ? oyInput.value : 0) || 0;

    this.offsetX = ox;
    this.offsetY = oy;

    this.calibration.printers[printerName] = {
      offsetX: ox,
      offsetY: oy,
      lastCalibrated: new Date().toISOString()
    };
    this.calibration.activePrinter = printerName;

    try {
      localStorage.setItem('rcpCalibration', JSON.stringify({
        printers: this.calibration.printers,
        activePrinter: this.calibration.activePrinter
      }));
    } catch (e) {
      console.warn('PrintEngine: Could not save calibration', e);
    }

    // Show saved status
    const savedStatus = document.getElementById('savedStatus');
    if (savedStatus) {
      savedStatus.style.display = 'block';
      savedStatus.classList.add('fade-in');
      setTimeout(() => {
        savedStatus.classList.remove('fade-in');
      }, 3000);
    }

    this.populateSavedPrinters();
    this.updateOffsetDisplay();
    this.showToast('✅ Calibration saved for "' + printerName + '"');
  },

  /* ═══════════════════════════════════════════
   *  SAVED PRINTERS DROPDOWN
   * ═══════════════════════════════════════════ */
  populateSavedPrinters() {
    const select = document.getElementById('savedPrinters');
    if (!select) return;

    // Keep the default "new printer" option
    select.innerHTML = '<option value="">-- New Printer --</option>';

    const printerNames = Object.keys(this.calibration.printers);
    printerNames.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      if (name === this.calibration.activePrinter) {
        opt.selected = true;
      }
      select.appendChild(opt);
    });
  },

  loadPrinterProfile(printerName) {
    if (!printerName || !this.calibration.printers[printerName]) return;

    const profile = this.calibration.printers[printerName];
    this.offsetX = profile.offsetX || 0;
    this.offsetY = profile.offsetY || 0;
    this.calibration.activePrinter = printerName;

    const nameInput = document.getElementById('printerName');
    const oxInput = document.getElementById('offsetX');
    const oyInput = document.getElementById('offsetY');

    if (nameInput) nameInput.value = printerName;
    if (oxInput) oxInput.value = this.offsetX;
    if (oyInput) oyInput.value = this.offsetY;

    this.updateOffsetDisplay();
    this.showToast('📋 Loaded profile: "' + printerName + '"');
  },

  /* ═══════════════════════════════════════════
   *  OFFSET BUTTONS (.offset-btn)
   * ═══════════════════════════════════════════ */
  bindOffsetButtons() {
    const buttons = document.querySelectorAll('.offset-btn');
    buttons.forEach(btn => {
      btn.addEventListener('click', () => {
        const axis = btn.getAttribute('data-axis'); // 'x' or 'y'
        const dir = parseInt(btn.getAttribute('data-dir'), 10); // -1 or +1
        const inputId = axis === 'x' ? 'offsetX' : 'offsetY';
        const input = document.getElementById(inputId);
        if (!input) return;

        let current = parseFloat(input.value) || 0;
        current = Math.round((current + dir * 0.1) * 10) / 10; // Avoid float issues
        current = Math.max(-10, Math.min(10, current)); // Clamp
        input.value = current;

        if (axis === 'x') {
          this.offsetX = current;
        } else {
          this.offsetY = current;
        }
        this.updateOffsetDisplay();
      });
    });

    // Also listen for manual input changes
    const oxInput = document.getElementById('offsetX');
    const oyInput = document.getElementById('offsetY');
    if (oxInput) {
      oxInput.addEventListener('input', () => {
        this.offsetX = parseFloat(oxInput.value) || 0;
        this.updateOffsetDisplay();
      });
    }
    if (oyInput) {
      oyInput.addEventListener('input', () => {
        this.offsetY = parseFloat(oyInput.value) || 0;
        this.updateOffsetDisplay();
      });
    }
  },

  updateOffsetDisplay() {
    const display = document.getElementById('offsetDisplay');
    if (display) {
      display.textContent = 'X: ' + this.offsetX.toFixed(1) + 'mm, Y: ' + this.offsetY.toFixed(1) + 'mm';
    }
  },

  /* ═══════════════════════════════════════════
   *  CALIBRATION EVENTS
   * ═══════════════════════════════════════════ */
  bindCalibrationEvents() {
    const btnSave = document.getElementById('btnSaveCalibration');
    if (btnSave) {
      btnSave.addEventListener('click', () => this.saveCalibration());
    }

    const btnTestPage = document.getElementById('btnPrintTestPage');
    if (btnTestPage) {
      btnTestPage.addEventListener('click', () => this.printCalibrationTestPage());
    }

    const btnVerify = document.getElementById('btnPrintVerify');
    if (btnVerify) {
      btnVerify.addEventListener('click', () => this.printVerifyPage());
    }

    const savedPrinters = document.getElementById('savedPrinters');
    if (savedPrinters) {
      savedPrinters.addEventListener('change', (e) => {
        this.loadPrinterProfile(e.target.value);
      });
    }
  },

  /* ═══════════════════════════════════════════
   *  PRINT FLOW EVENTS (Manual Duplex)
   * ═══════════════════════════════════════════ */
  bindPrintFlowEvents() {
    const btnFront = document.getElementById('btnPrintFront');
    const btnFlip = document.getElementById('btnFlipDone');
    const btnBack = document.getElementById('btnPrintBack');

    if (btnFront) {
      btnFront.addEventListener('click', () => this.printFront());
    }

    if (btnFlip) {
      btnFlip.addEventListener('click', () => this.flipDone());
    }

    if (btnBack) {
      btnBack.addEventListener('click', () => this.printBack());
    }
  },

  setActiveStep(stepNum) {
    const steps = document.querySelectorAll('.print-step[data-step]');
    steps.forEach(step => {
      const s = parseInt(step.getAttribute('data-step'), 10);
      step.classList.remove('active', 'completed');
      if (s < stepNum) {
        step.classList.add('completed');
      } else if (s === stepNum) {
        step.classList.add('active');
      }
    });
  },

  printFront() {
    const printArea = document.getElementById('printArea');
    if (!printArea) return;

    if (this.frontContentHTML) {
      printArea.innerHTML = this.frontContentHTML;
    } else {
      // If no content was set, show a placeholder message
      printArea.innerHTML = '<div style="padding:20mm;text-align:center;font-size:14pt;">No front content available. Please upload a PDF or generate a card first.</div>';
    }

    // Set page size via dynamic style
    this.setPageSize(this.cardWidth, this.cardHeight);

    // Print
    window.print();

    // Advance to step 2
    this.setActiveStep(2);
  },

  flipDone() {
    // Advance to step 3
    this.setActiveStep(3);
    this.updateOffsetDisplay();
  },

  printBack() {
    const printArea = document.getElementById('printArea');
    if (!printArea) return;

    if (this.backContentHTML) {
      // Wrap in a container that applies offset correction
      printArea.innerHTML =
        '<div class="print-card back-page" style="' +
        '--offset-x: ' + this.offsetX + 'mm; ' +
        '--offset-y: ' + this.offsetY + 'mm; ' +
        'position: relative; ' +
        'left: var(--offset-x); ' +
        'top: var(--offset-y);' +
        '">' +
        this.backContentHTML +
        '</div>';
    } else {
      printArea.innerHTML = '<div style="padding:20mm;text-align:center;font-size:14pt;">No back content available.</div>';
    }

    this.setPageSize(this.cardWidth, this.cardHeight);
    window.print();
  },

  /* ═══════════════════════════════════════════
   *  DYNAMIC @page SIZE
   * ═══════════════════════════════════════════ */
  setPageSize(widthMM, heightMM) {
    // Remove any previously injected page-size style
    let existing = document.getElementById('dynamic-page-size');
    if (existing) existing.remove();

    const style = document.createElement('style');
    style.id = 'dynamic-page-size';
    style.textContent = '@page { size: ' + widthMM + 'mm ' + heightMM + 'mm; margin: 0; }';
    document.head.appendChild(style);
  },

  /* ═══════════════════════════════════════════
   *  PRINT CARD BUTTON (from Maker tab)
   * ═══════════════════════════════════════════ */
  bindPrintCardButton() {
    const btnPrintCard = document.getElementById('btnPrintCard');
    if (!btnPrintCard) return;

    btnPrintCard.addEventListener('click', () => {
      this.openPrintCardModal();
    });
  },

  openPrintCardModal() {
    const overlay = document.getElementById('modalOverlay');
    const body = document.getElementById('modalBody');
    const closeBtn = document.getElementById('modalClose');
    if (!overlay || !body) return;

    body.innerHTML =
      '<h3 style="margin-bottom:16px;">🖨️ Print Options</h3>' +
      '<p style="margin-bottom:12px;">कौन सा page print करना है?</p>' +
      '<div style="display:flex;flex-direction:column;gap:10px;">' +
        '<button class="btn-primary" id="modalPrintFrontOnly" style="padding:10px 16px;border-radius:8px;border:none;cursor:pointer;font-size:14px;">📄 Front Page Only</button>' +
        '<button class="btn-primary" id="modalPrintBackOnly" style="padding:10px 16px;border-radius:8px;border:none;cursor:pointer;font-size:14px;">📄 Back Page Only</button>' +
        '<button class="btn-primary" id="modalPrintBoth" style="padding:10px 16px;border-radius:8px;border:none;cursor:pointer;font-size:14px;">📄 Both (Manual Duplex)</button>' +
        '<button class="btn-primary" id="modalPrintMonth" style="padding:10px 16px;border-radius:8px;border:none;cursor:pointer;font-size:14px;">📅 Month Page</button>' +
      '</div>';

    overlay.classList.add('active');

    // Close button
    if (closeBtn) {
      closeBtn.onclick = () => overlay.classList.remove('active');
    }
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.classList.remove('active');
    }, { once: true });

    // Print handlers
    const modalPrintFrontOnly = document.getElementById('modalPrintFrontOnly');
    const modalPrintBackOnly = document.getElementById('modalPrintBackOnly');
    const modalPrintBoth = document.getElementById('modalPrintBoth');
    const modalPrintMonth = document.getElementById('modalPrintMonth');

    if (modalPrintFrontOnly) {
      modalPrintFrontOnly.addEventListener('click', () => {
        overlay.classList.remove('active');
        this.printCardPreview('front');
      });
    }
    if (modalPrintBackOnly) {
      modalPrintBackOnly.addEventListener('click', () => {
        overlay.classList.remove('active');
        this.printCardPreview('back');
      });
    }
    if (modalPrintBoth) {
      modalPrintBoth.addEventListener('click', () => {
        overlay.classList.remove('active');
        this.printCardPreview('both');
      });
    }
    if (modalPrintMonth) {
      modalPrintMonth.addEventListener('click', () => {
        overlay.classList.remove('active');
        this.printCardPreview('month');
      });
    }
  },

  printCardPreview(mode) {
    const previewWrapper = document.getElementById('previewWrapper');
    const printArea = document.getElementById('printArea');
    if (!previewWrapper || !printArea) return;

    // Get the current preview HTML
    const previewContent = previewWrapper.innerHTML;

    if (mode === 'front') {
      printArea.innerHTML = '<div class="print-card front-page">' + previewContent + '</div>';
      this.setPageSize(this.cardWidth, this.cardHeight);
      window.print();
    } else if (mode === 'back') {
      // Apply offset for back page
      printArea.innerHTML =
        '<div class="print-card back-page" style="' +
        '--offset-x: ' + this.offsetX + 'mm; ' +
        '--offset-y: ' + this.offsetY + 'mm; ' +
        'position: relative; ' +
        'left: var(--offset-x); ' +
        'top: var(--offset-y);' +
        '">' + previewContent + '</div>';
      this.setPageSize(this.cardWidth, this.cardHeight);
      window.print();
    } else if (mode === 'both') {
      // Set front content and use duplex flow
      this.frontContentHTML = '<div class="print-card front-page">' + previewContent + '</div>';
      this.backContentHTML = previewContent;

      // Show print flow section if visible in a tab, or just start
      const printFlow = document.getElementById('printFlow');
      if (printFlow) {
        printFlow.style.display = 'block';
      }
      this.setActiveStep(1);
      this.printFront();
    } else if (mode === 'month') {
      printArea.innerHTML = '<div class="print-card month-page">' + previewContent + '</div>';
      this.setPageSize(this.monthWidth, this.monthHeight);
      window.print();
    }
  },

  /* ═══════════════════════════════════════════
   *  PDF DOWNLOAD (html2canvas + jsPDF)
   * ═══════════════════════════════════════════ */
  bindDownloadPDFButton() {
    const btnDownload = document.getElementById('btnDownloadPDF');
    if (!btnDownload) return;

    btnDownload.addEventListener('click', () => this.downloadPDF());
  },

  async downloadPDF() {
    const previewWrapper = document.getElementById('previewWrapper');
    if (!previewWrapper) {
      this.showToast('⚠️ No preview content to download.');
      return;
    }

    // Determine current preview tab to decide PDF size
    const activeTab = document.querySelector('.prev-tab.active');
    const tabType = activeTab ? activeTab.getAttribute('data-preview') : 'front';

    let pdfWidthMM, pdfHeightMM;
    if (tabType === 'month') {
      pdfWidthMM = this.monthWidth;   // 110mm
      pdfHeightMM = this.monthHeight; // 154mm
    } else {
      pdfWidthMM = this.cardWidth;    // 156mm
      pdfHeightMM = this.cardHeight;  // 113mm
    }

    this.showToast('📥 Generating PDF...');

    try {
      // Check if html2canvas and jsPDF are available
      if (typeof html2canvas === 'undefined') {
        this.showToast('⚠️ html2canvas library not loaded.');
        return;
      }
      if (typeof window.jspdf === 'undefined' && typeof jspdf === 'undefined') {
        this.showToast('⚠️ jsPDF library not loaded.');
        return;
      }

      const canvas = await html2canvas(previewWrapper, {
        scale: 3,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false
      });

      const imgData = canvas.toDataURL('image/png');
      const orientation = pdfWidthMM > pdfHeightMM ? 'landscape' : 'portrait';

      // jsPDF UMD exposes under window.jspdf
      const { jsPDF } = window.jspdf || jspdf;
      const pdf = new jsPDF({
        orientation: orientation,
        unit: 'mm',
        format: [pdfWidthMM, pdfHeightMM]
      });

      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidthMM, pdfHeightMM);

      const fileName = 'ration_card_' + (tabType || 'page') + '_' + Date.now() + '.pdf';
      pdf.save(fileName);

      this.showToast('✅ PDF downloaded: ' + fileName);
    } catch (err) {
      console.error('PDF download error:', err);
      this.showToast('❌ PDF generation failed: ' + err.message);
    }
  },

  /* ═══════════════════════════════════════════
   *  CALIBRATION TEST PAGE
   * ═══════════════════════════════════════════ */
  printCalibrationTestPage() {
    const area = document.getElementById('calibrationPrintArea');
    if (!area) return;

    // Build the calibration test page HTML
    const testPageHTML = this.generateCalibrationTestPageHTML();
    area.innerHTML = testPageHTML;

    // Set page size to A4
    this.setPageSize(210, 297);

    // Print (user prints front, flips, prints again for back)
    window.print();

    this.showToast('🖨️ Calibration test page sent to printer. Front print करें, फिर paper flip करके same page back print करें।');
  },

  generateCalibrationTestPageHTML() {
    const pageW = 210; // A4 width mm
    const pageH = 297; // A4 height mm
    const margin = 15; // mm from edge for corner marks

    // Crosshair SVG inline
    const crosshair = (x, y, label) => {
      return '<div style="position:absolute; left:' + x + 'mm; top:' + y + 'mm; transform:translate(-50%,-50%); text-align:center; font-size:8pt; color:#000;">' +
        '<div style="font-size:24pt; line-height:1;">✚</div>' +
        '<div style="font-size:6pt; margin-top:1mm;">' + label + '</div>' +
      '</div>';
    };

    // Corner positions
    const corners = [
      { x: margin, y: margin, label: 'TL' },
      { x: pageW - margin, y: margin, label: 'TR' },
      { x: margin, y: pageH - margin, label: 'BL' },
      { x: pageW - margin, y: pageH - margin, label: 'BR' },
      { x: pageW / 2, y: pageH / 2, label: 'CENTER' }
    ];

    let crosshairsHTML = '';
    corners.forEach(c => {
      crosshairsHTML += crosshair(c.x, c.y, c.label);
    });

    // Horizontal ruler (top, centered)
    let hRulerHTML = '<div style="position:absolute; left:30mm; top:25mm; width:150mm; height:10mm;">';
    hRulerHTML += '<div style="border-top:0.5pt solid #000; width:100%; position:relative;">';
    for (let i = 0; i <= 15; i++) {
      const pos = i * 10; // mm
      const tickH = i % 5 === 0 ? 6 : (i % 1 === 0 ? 3 : 2);
      hRulerHTML += '<div style="position:absolute; left:' + pos + 'mm; top:0; width:0; height:' + tickH + 'mm; border-left:0.3pt solid #000;"></div>';
      if (i % 1 === 0) {
        hRulerHTML += '<div style="position:absolute; left:' + pos + 'mm; top:' + (tickH + 0.5) + 'mm; transform:translateX(-50%); font-size:5pt; color:#333;">' + i + '</div>';
      }
    }
    // Sub-ticks for mm
    for (let i = 0; i <= 150; i++) {
      if (i % 10 !== 0) {
        const tickH = i % 5 === 0 ? 4 : 2;
        hRulerHTML += '<div style="position:absolute; left:' + i + 'mm; top:0; width:0; height:' + tickH + 'mm; border-left:0.2pt solid #666;"></div>';
      }
    }
    hRulerHTML += '</div></div>';

    // Vertical ruler (left side)
    let vRulerHTML = '<div style="position:absolute; left:20mm; top:40mm; width:10mm; height:200mm;">';
    vRulerHTML += '<div style="border-left:0.5pt solid #000; height:100%; position:relative;">';
    for (let i = 0; i <= 20; i++) {
      const pos = i * 10;
      const tickW = i % 5 === 0 ? 6 : 3;
      vRulerHTML += '<div style="position:absolute; top:' + pos + 'mm; left:0; height:0; width:' + tickW + 'mm; border-top:0.3pt solid #000;"></div>';
      if (i % 1 === 0) {
        vRulerHTML += '<div style="position:absolute; top:' + pos + 'mm; left:' + (tickW + 1) + 'mm; transform:translateY(-50%); font-size:5pt; color:#333;">' + i + '</div>';
      }
    }
    for (let i = 0; i <= 200; i++) {
      if (i % 10 !== 0) {
        const tickW = i % 5 === 0 ? 4 : 2;
        vRulerHTML += '<div style="position:absolute; top:' + i + 'mm; left:0; height:0; width:' + tickW + 'mm; border-top:0.2pt solid #666;"></div>';
      }
    }
    vRulerHTML += '</div></div>';

    // 50mm x 50mm test square (centered)
    const sqX = (pageW - 50) / 2;
    const sqY = (pageH - 50) / 2 + 30; // Offset down a bit from center crosshair
    const testSquareHTML =
      '<div style="position:absolute; left:' + sqX + 'mm; top:' + sqY + 'mm; width:50mm; height:50mm; border:0.5pt solid #000; box-sizing:border-box;">' +
        '<div style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); text-align:center; font-size:7pt; color:#555;">' +
          '<div>50mm × 50mm</div>' +
          '<div>Test Square</div>' +
        '</div>' +
        // Diagonal lines for alignment reference
        '<div style="position:absolute; top:0; left:0; width:100%; height:100%; overflow:hidden;">' +
          '<svg viewBox="0 0 50 50" style="width:50mm;height:50mm;" xmlns="http://www.w3.org/2000/svg">' +
            '<line x1="0" y1="0" x2="50" y2="50" stroke="#ccc" stroke-width="0.1"/>' +
            '<line x1="50" y1="0" x2="0" y2="50" stroke="#ccc" stroke-width="0.1"/>' +
          '</svg>' +
        '</div>' +
      '</div>';

    // Instructions text at bottom
    const instructionsHTML =
      '<div style="position:absolute; left:30mm; bottom:20mm; right:30mm; text-align:center; font-size:9pt; color:#333; line-height:1.6;">' +
        '<strong>CALIBRATION TEST PAGE</strong><br>' +
        'Print at <strong>100% scale</strong> (no fit-to-page). Print this page on <strong>BOTH sides</strong> (front and back).<br>' +
        'Hold to light — measure the offset between front and back crosshair marks with a ruler.<br>' +
        '<span style="font-size:7pt; color:#888;">RationCardTool — rcp.bis24.in — Calibration System v1.0</span>' +
      '</div>';

    // Title
    const titleHTML =
      '<div style="position:absolute; left:30mm; top:10mm; right:30mm; text-align:center; font-size:11pt; font-weight:bold; color:#000;">' +
        '🎯 Printer Calibration Test Page' +
      '</div>';

    return '<div class="calibration-test-page" style="' +
      'width:210mm; height:297mm; position:relative; ' +
      'background:#fff; color:#000; font-family:\'Inter\',sans-serif; ' +
      'box-sizing:border-box; overflow:hidden; page-break-after:always;' +
      '">' +
      titleHTML +
      crosshairsHTML +
      hRulerHTML +
      vRulerHTML +
      testSquareHTML +
      instructionsHTML +
    '</div>';
  },

  /* ═══════════════════════════════════════════
   *  VERIFY PRINT PAGE
   * ═══════════════════════════════════════════ */
  printVerifyPage() {
    const area = document.getElementById('calibrationPrintArea');
    if (!area) return;

    area.innerHTML = this.generateVerifyPageHTML();
    this.setPageSize(210, 297);
    window.print();
    this.showToast('🖨️ Verification page sent to printer. Check if crosshairs now align!');
  },

  generateVerifyPageHTML() {
    const ox = this.offsetX;
    const oy = this.offsetY;

    // A smaller verification page with fine grid and crosshairs
    // The "front" side has marks at normal positions
    // The "back" side content is offset to simulate correction

    const pageW = 210;
    const pageH = 297;

    // Fine grid (5mm spacing, lighter; 10mm spacing, darker)
    let gridHTML = '';
    // Vertical lines
    for (let x = 20; x <= 190; x += 5) {
      const color = x % 10 === 0 ? '#bbb' : '#ddd';
      const weight = x % 10 === 0 ? '0.3pt' : '0.15pt';
      gridHTML += '<div style="position:absolute; left:' + x + 'mm; top:30mm; width:0; height:200mm; border-left:' + weight + ' solid ' + color + ';"></div>';
    }
    // Horizontal lines
    for (let y = 30; y <= 230; y += 5) {
      const color = y % 10 === 0 ? '#bbb' : '#ddd';
      const weight = y % 10 === 0 ? '0.3pt' : '0.15pt';
      gridHTML += '<div style="position:absolute; left:20mm; top:' + y + 'mm; height:0; width:170mm; border-top:' + weight + ' solid ' + color + ';"></div>';
    }

    // Crosshair marks for verification
    const marks = [
      { x: 40, y: 50 },
      { x: 105, y: 50 },
      { x: 170, y: 50 },
      { x: 40, y: 148 },
      { x: 105, y: 148 },
      { x: 170, y: 148 },
      { x: 40, y: 220 },
      { x: 105, y: 220 },
      { x: 170, y: 220 }
    ];

    let marksHTML = '';
    marks.forEach(m => {
      marksHTML += '<div style="position:absolute; left:' + m.x + 'mm; top:' + m.y + 'mm; transform:translate(-50%,-50%); font-size:18pt; color:#000; line-height:1;">✚</div>';
    });

    const infoHTML =
      '<div style="position:absolute; left:30mm; top:10mm; right:30mm; text-align:center; font-size:10pt; color:#000;">' +
        '<strong>🔍 Verification Page</strong><br>' +
        '<span style="font-size:8pt;">Applied Offset — X: ' + ox.toFixed(1) + 'mm, Y: ' + oy.toFixed(1) + 'mm</span><br>' +
        '<span style="font-size:7pt; color:#666;">Print BOTH sides. Hold to light. All ✚ marks should overlap perfectly.</span>' +
      '</div>';

    const backNoteHTML =
      '<div style="position:absolute; left:30mm; bottom:20mm; right:30mm; text-align:center; font-size:8pt; color:#888;">' +
        'Front and Back pages are identical. After printing both sides, hold paper to light.<br>' +
        'If marks align perfectly, calibration is correct! ✅' +
      '</div>';

    return '<div style="' +
      'width:210mm; height:297mm; position:relative; ' +
      'background:#fff; color:#000; font-family:\'Inter\',sans-serif; ' +
      'box-sizing:border-box; overflow:hidden;' +
      '">' +
      infoHTML +
      gridHTML +
      marksHTML +
      backNoteHTML +
    '</div>';
  },

  /* ═══════════════════════════════════════════
   *  TOAST NOTIFICATION HELPER
   * ═══════════════════════════════════════════ */
  showToast(message, duration) {
    duration = duration || 3000;
    const container = document.getElementById('toastContainer');
    if (!container) {
      console.log('Toast:', message);
      return;
    }

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    toast.style.cssText =
      'background: rgba(30,30,50,0.95); color:#fff; padding:12px 20px; border-radius:10px; ' +
      'margin-bottom:8px; font-size:14px; max-width:400px; box-shadow:0 4px 20px rgba(0,0,0,0.3); ' +
      'animation: toastSlideIn 0.3s ease; backdrop-filter:blur(10px);';

    container.appendChild(toast);

    setTimeout(() => {
      toast.style.animation = 'toastSlideOut 0.3s ease';
      toast.addEventListener('animationend', () => toast.remove());
    }, duration);
  }
};

/* ═══════════════════════════════════════════════
 *  AUTO-INIT ON DOM READY
 * ═══════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  PrintEngine.init();
});
