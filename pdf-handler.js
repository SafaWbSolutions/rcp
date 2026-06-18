/**
 * PdfHandler — Handles PDF upload, rendering with PDF.js (v3.11 legacy global build),
 * page thumbnails, page assignment, crop/position, and integration with PrintEngine.
 *
 * DOM Dependencies (from index.html):
 *   #uploadArea, #pdfFileInput, #btnBrowsePdf,
 *   #pdfPagesGrid, #pagesContainer,
 *   #pageAssignment, #assignFront, #assignBack, #assignMonthL, #assignMonthR,
 *   #sizeSelector, #printFlow,
 *   #cropArea, #cropCanvas, #cropFrame, #cropZoom, #zoomValue, #btnResetCrop
 */

const PdfHandler = {

  /* ═══════════════════════════════════════════
   *  STATE
   * ═══════════════════════════════════════════ */
  pdfjsLib: null,
  pdfDoc: null,
  pages: [],           // Array of { pageNum, canvas, selected }
  pageCanvases: {},    // { pageNum: canvas } — high-res renders for crop

  // Page assignment mapping
  assignment: {
    front: null,
    back: null,
    monthL: null,
    monthR: null
  },

  // Crop state
  crop: {
    pageNum: null,
    zoom: 100,
    offsetX: 0,
    offsetY: 0,
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0,
    startOffsetX: 0,
    startOffsetY: 0,
    renderedCanvas: null
  },

  /* ═══════════════════════════════════════════
   *  INIT
   * ═══════════════════════════════════════════ */
  async init() {
    await this.loadPdfJs();
    this.bindEvents();
  },

  /* ═══════════════════════════════════════════
   *  LOAD PDF.js (Legacy v3.11 Global Build)
   * ═══════════════════════════════════════════ */
  loadPdfJs() {
    return new Promise((resolve, reject) => {
      // If already loaded, skip
      if (window.pdfjsLib && window.pdfjsLib.getDocument) {
        this.pdfjsLib = window.pdfjsLib;
        this.pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        console.log('PdfHandler: PDF.js already available (reused).');
        resolve();
        return;
      }

      // Remove any existing pdf.js module script that might conflict
      // (the HTML has a v4 module script tag — it won't set window.pdfjsLib for us)

      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      script.onload = () => {
        if (window.pdfjsLib) {
          this.pdfjsLib = window.pdfjsLib;
          this.pdfjsLib.GlobalWorkerOptions.workerSrc =
            'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
          console.log('PdfHandler: PDF.js v3.11.174 loaded successfully.');
          resolve();
        } else {
          console.error('PdfHandler: PDF.js loaded but pdfjsLib not found on window.');
          reject(new Error('pdfjsLib not available'));
        }
      };
      script.onerror = () => {
        console.error('PdfHandler: Failed to load PDF.js from CDN.');
        reject(new Error('Failed to load PDF.js'));
      };
      document.head.appendChild(script);
    });
  },

  /* ═══════════════════════════════════════════
   *  BIND EVENTS
   * ═══════════════════════════════════════════ */
  bindEvents() {
    this.bindUploadEvents();
    this.bindAssignmentEvents();
    this.bindCropEvents();
  },

  /* ─── Upload Area: Drag & Drop + Click ─── */
  bindUploadEvents() {
    const uploadArea = document.getElementById('uploadArea');
    const fileInput = document.getElementById('pdfFileInput');
    const btnBrowse = document.getElementById('btnBrowsePdf');

    if (!uploadArea || !fileInput) return;

    // Browse button
    if (btnBrowse) {
      btnBrowse.addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.click();
      });
    }

    // Click on upload area
    uploadArea.addEventListener('click', () => {
      fileInput.click();
    });

    // File input change
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file && file.type === 'application/pdf') {
        this.handleFile(file);
      } else if (file) {
        this.showToast('⚠️ Please select a valid PDF file.');
      }
    });

    // Drag and drop
    uploadArea.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.stopPropagation();
      uploadArea.classList.add('drag-over');
    });

    uploadArea.addEventListener('dragleave', (e) => {
      e.preventDefault();
      e.stopPropagation();
      uploadArea.classList.remove('drag-over');
    });

    uploadArea.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      uploadArea.classList.remove('drag-over');

      const files = e.dataTransfer.files;
      if (files.length > 0 && files[0].type === 'application/pdf') {
        this.handleFile(files[0]);
      } else {
        this.showToast('⚠️ Only PDF files are accepted.');
      }
    });
  },

  /* ─── Page Assignment Dropdowns ─── */
  bindAssignmentEvents() {
    const ids = ['assignFront', 'assignBack', 'assignMonthL', 'assignMonthR'];
    const keys = ['front', 'back', 'monthL', 'monthR'];

    ids.forEach((id, i) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('change', () => {
          const val = el.value;
          this.assignment[keys[i]] = val ? parseInt(val, 10) : null;
          this.onAssignmentChanged();
        });
      }
    });
  },

  /* ─── Crop & Position ─── */
  bindCropEvents() {
    const cropCanvas = document.getElementById('cropCanvas');
    const zoomSlider = document.getElementById('cropZoom');
    const zoomValue = document.getElementById('zoomValue');
    const btnReset = document.getElementById('btnResetCrop');

    if (zoomSlider) {
      zoomSlider.addEventListener('input', () => {
        this.crop.zoom = parseInt(zoomSlider.value, 10);
        if (zoomValue) zoomValue.textContent = this.crop.zoom + '%';
        this.renderCropCanvas();
      });
    }

    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this.crop.zoom = 100;
        this.crop.offsetX = 0;
        this.crop.offsetY = 0;
        if (zoomSlider) zoomSlider.value = 100;
        if (zoomValue) zoomValue.textContent = '100%';
        this.renderCropCanvas();
      });
    }

    if (cropCanvas) {
      // Mouse drag for positioning
      cropCanvas.addEventListener('mousedown', (e) => {
        this.crop.isDragging = true;
        this.crop.dragStartX = e.clientX;
        this.crop.dragStartY = e.clientY;
        this.crop.startOffsetX = this.crop.offsetX;
        this.crop.startOffsetY = this.crop.offsetY;
        cropCanvas.style.cursor = 'grabbing';
      });

      document.addEventListener('mousemove', (e) => {
        if (!this.crop.isDragging) return;
        const dx = e.clientX - this.crop.dragStartX;
        const dy = e.clientY - this.crop.dragStartY;
        this.crop.offsetX = this.crop.startOffsetX + dx;
        this.crop.offsetY = this.crop.startOffsetY + dy;
        this.renderCropCanvas();
      });

      document.addEventListener('mouseup', () => {
        if (this.crop.isDragging) {
          this.crop.isDragging = false;
          cropCanvas.style.cursor = 'grab';
        }
      });

      // Touch events for mobile
      cropCanvas.addEventListener('touchstart', (e) => {
        if (e.touches.length === 1) {
          this.crop.isDragging = true;
          this.crop.dragStartX = e.touches[0].clientX;
          this.crop.dragStartY = e.touches[0].clientY;
          this.crop.startOffsetX = this.crop.offsetX;
          this.crop.startOffsetY = this.crop.offsetY;
        }
      }, { passive: true });

      document.addEventListener('touchmove', (e) => {
        if (!this.crop.isDragging || e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - this.crop.dragStartX;
        const dy = e.touches[0].clientY - this.crop.dragStartY;
        this.crop.offsetX = this.crop.startOffsetX + dx;
        this.crop.offsetY = this.crop.startOffsetY + dy;
        this.renderCropCanvas();
      }, { passive: true });

      document.addEventListener('touchend', () => {
        this.crop.isDragging = false;
      });
    }
  },

  /* ═══════════════════════════════════════════
   *  HANDLE FILE (Read as ArrayBuffer, load PDF)
   * ═══════════════════════════════════════════ */
  async handleFile(file) {
    if (!this.pdfjsLib) {
      this.showToast('⚠️ PDF.js not loaded yet. Please wait...');
      return;
    }

    this.showToast('📂 Loading PDF: ' + file.name);

    try {
      const arrayBuffer = await this.readFileAsArrayBuffer(file);
      const loadingTask = this.pdfjsLib.getDocument({ data: arrayBuffer });
      this.pdfDoc = await loadingTask.promise;

      console.log('PdfHandler: PDF loaded, pages:', this.pdfDoc.numPages);
      this.showToast('✅ PDF loaded — ' + this.pdfDoc.numPages + ' page(s) found.');

      // Update upload area to show loaded state
      this.updateUploadAreaLoaded(file.name, this.pdfDoc.numPages);

      // Render thumbnails
      await this.renderThumbnails();

      // Populate page assignment dropdowns
      this.populateAssignmentDropdowns();

      // Show sections
      this.showSection('pdfPagesGrid');
      this.showSection('pageAssignment');

    } catch (err) {
      console.error('PdfHandler: Error loading PDF', err);
      this.showToast('❌ Failed to load PDF: ' + err.message);
    }
  },

  readFileAsArrayBuffer(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(file);
    });
  },

  updateUploadAreaLoaded(fileName, pageCount) {
    const uploadArea = document.getElementById('uploadArea');
    if (!uploadArea) return;

    uploadArea.innerHTML =
      '<div class="upload-icon" style="font-size:40px;">✅</div>' +
      '<h3 style="margin:8px 0 4px;">' + this.escapeHTML(fileName) + '</h3>' +
      '<p>' + pageCount + ' page(s) loaded</p>' +
      '<button class="btn-outline" id="btnBrowsePdf" style="margin-top:8px;">📁 Change File</button>';

    // Re-bind browse button
    const newBrowse = document.getElementById('btnBrowsePdf');
    const fileInput = document.getElementById('pdfFileInput');
    if (newBrowse && fileInput) {
      newBrowse.addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.click();
      });
    }
  },

  /* ═══════════════════════════════════════════
   *  RENDER THUMBNAILS
   * ═══════════════════════════════════════════ */
  async renderThumbnails() {
    const container = document.getElementById('pagesContainer');
    if (!container || !this.pdfDoc) return;

    container.innerHTML = '';
    this.pages = [];
    this.pageCanvases = {};

    const totalPages = this.pdfDoc.numPages;

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      try {
        const page = await this.pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale: 0.4 }); // Thumbnail scale

        // Create canvas
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');

        await page.render({
          canvasContext: ctx,
          viewport: viewport
        }).promise;

        // Create thumbnail wrapper
        const thumbDiv = document.createElement('div');
        thumbDiv.className = 'page-thumbnail';
        thumbDiv.setAttribute('data-page', pageNum);
        thumbDiv.style.cssText =
          'display:inline-flex; flex-direction:column; align-items:center; ' +
          'padding:8px; margin:6px; border:2px solid transparent; border-radius:10px; ' +
          'cursor:pointer; transition:all 0.2s ease; background:rgba(255,255,255,0.05);';

        canvas.style.cssText =
          'border-radius:6px; box-shadow:0 2px 8px rgba(0,0,0,0.2); max-width:150px;';

        const label = document.createElement('span');
        label.textContent = 'Page ' + pageNum;
        label.style.cssText =
          'margin-top:6px; font-size:12px; font-weight:500; color:var(--text-secondary, #aaa);';

        thumbDiv.appendChild(canvas);
        thumbDiv.appendChild(label);
        container.appendChild(thumbDiv);

        // Store reference
        this.pages.push({
          pageNum: pageNum,
          canvas: canvas,
          selected: false
        });

        // Click to select/deselect
        thumbDiv.addEventListener('click', () => {
          this.toggleThumbnailSelection(thumbDiv, pageNum);
        });

      } catch (err) {
        console.error('PdfHandler: Error rendering page ' + pageNum, err);
      }
    }
  },

  toggleThumbnailSelection(thumbDiv, pageNum) {
    const isSelected = thumbDiv.classList.contains('selected');

    if (isSelected) {
      thumbDiv.classList.remove('selected');
      thumbDiv.style.borderColor = 'transparent';
      thumbDiv.style.background = 'rgba(255,255,255,0.05)';
    } else {
      thumbDiv.classList.add('selected');
      thumbDiv.style.borderColor = 'var(--accent-primary, #6c5ce7)';
      thumbDiv.style.background = 'rgba(108,92,231,0.1)';
    }

    // Update pages array
    const pageObj = this.pages.find(p => p.pageNum === pageNum);
    if (pageObj) pageObj.selected = !isSelected;

    // Show crop area for the last selected page
    if (!isSelected) {
      this.showCropForPage(pageNum);
    }
  },

  /* ═══════════════════════════════════════════
   *  POPULATE ASSIGNMENT DROPDOWNS
   * ═══════════════════════════════════════════ */
  populateAssignmentDropdowns() {
    const ids = ['assignFront', 'assignBack', 'assignMonthL', 'assignMonthR'];
    const totalPages = this.pdfDoc ? this.pdfDoc.numPages : 0;

    ids.forEach(id => {
      const select = document.getElementById(id);
      if (!select) return;

      // Clear existing options except first
      select.innerHTML = '<option value="">-- Select --</option>';

      for (let p = 1; p <= totalPages; p++) {
        const opt = document.createElement('option');
        opt.value = p;
        opt.textContent = 'Page ' + p;
        select.appendChild(opt);
      }
    });

    // Auto-assign if there are exactly 2 or 4 pages
    if (totalPages >= 1) {
      const af = document.getElementById('assignFront');
      if (af) { af.value = '1'; this.assignment.front = 1; }
    }
    if (totalPages >= 2) {
      const ab = document.getElementById('assignBack');
      if (ab) { ab.value = '2'; this.assignment.back = 2; }
    }
    if (totalPages >= 3) {
      const ml = document.getElementById('assignMonthL');
      if (ml) { ml.value = '3'; this.assignment.monthL = 3; }
    }
    if (totalPages >= 4) {
      const mr = document.getElementById('assignMonthR');
      if (mr) { mr.value = '4'; this.assignment.monthR = 4; }
    }

    // Trigger assignment change to show print flow
    this.onAssignmentChanged();
  },

  /* ═══════════════════════════════════════════
   *  ON ASSIGNMENT CHANGED
   * ═══════════════════════════════════════════ */
  onAssignmentChanged() {
    const hasFront = this.assignment.front !== null;
    const hasBack = this.assignment.back !== null;
    const hasAnyAssignment = hasFront || hasBack ||
      this.assignment.monthL !== null || this.assignment.monthR !== null;

    if (hasAnyAssignment) {
      this.showSection('sizeSelector');
      this.showSection('printFlow');
      this.preparePrintContent();
    }
  },

  /* ═══════════════════════════════════════════
   *  PREPARE PRINT CONTENT FROM PDF PAGES
   * ═══════════════════════════════════════════ */
  async preparePrintContent() {
    // Render assigned pages at high resolution and set them as PrintEngine content
    if (typeof PrintEngine === 'undefined') return;

    // Determine card size from size selector
    const sizeRadio = document.querySelector('input[name="printSize"]:checked');
    const sizeType = sizeRadio ? sizeRadio.value : 'card';

    let targetWidthMM, targetHeightMM;
    if (sizeType === 'month') {
      targetWidthMM = 110;
      targetHeightMM = 154;
      PrintEngine.cardWidth = targetWidthMM;
      PrintEngine.cardHeight = targetHeightMM;
    } else {
      targetWidthMM = 156;
      targetHeightMM = 113;
      PrintEngine.cardWidth = targetWidthMM;
      PrintEngine.cardHeight = targetHeightMM;
    }

    // Render front page
    if (this.assignment.front) {
      const frontCanvas = await this.renderPageHighRes(this.assignment.front, targetWidthMM, targetHeightMM);
      if (frontCanvas) {
        PrintEngine.frontContentHTML =
          '<div style="width:' + targetWidthMM + 'mm; height:' + targetHeightMM + 'mm; overflow:hidden;">' +
          '<img src="' + frontCanvas.toDataURL('image/png') + '" style="width:100%; height:100%; object-fit:contain;">' +
          '</div>';
      }
    }

    // Render back page
    if (this.assignment.back) {
      const backCanvas = await this.renderPageHighRes(this.assignment.back, targetWidthMM, targetHeightMM);
      if (backCanvas) {
        PrintEngine.backContentHTML =
          '<div style="width:' + targetWidthMM + 'mm; height:' + targetHeightMM + 'mm; overflow:hidden;">' +
          '<img src="' + backCanvas.toDataURL('image/png') + '" style="width:100%; height:100%; object-fit:contain;">' +
          '</div>';
      }
    }

    // Also listen for size changes
    const sizeOptions = document.querySelectorAll('input[name="printSize"]');
    sizeOptions.forEach(opt => {
      // Remove old listener to prevent stacking
      opt.removeEventListener('change', this._sizeChangeHandler);
      this._sizeChangeHandler = () => this.preparePrintContent();
      opt.addEventListener('change', this._sizeChangeHandler);
    });
  },

  /* ═══════════════════════════════════════════
   *  RENDER A PDF PAGE AT HIGH RESOLUTION
   * ═══════════════════════════════════════════ */
  async renderPageHighRes(pageNum, targetWidthMM, targetHeightMM) {
    if (!this.pdfDoc) return null;

    try {
      const page = await this.pdfDoc.getPage(pageNum);

      // Convert mm to pixels at 300 DPI for high quality print
      // 1 inch = 25.4 mm, 300 DPI
      const dpi = 300;
      const targetWidthPx = (targetWidthMM / 25.4) * dpi;
      const targetHeightPx = (targetHeightMM / 25.4) * dpi;

      // Get the default viewport to know the aspect ratio
      const defaultViewport = page.getViewport({ scale: 1 });

      // Calculate scale to fit the target dimensions
      const scaleX = targetWidthPx / defaultViewport.width;
      const scaleY = targetHeightPx / defaultViewport.height;
      const scale = Math.min(scaleX, scaleY); // Fit within bounds

      const viewport = page.getViewport({ scale: scale });

      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');

      // White background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvasContext: ctx,
        viewport: viewport
      }).promise;

      // Cache it
      this.pageCanvases[pageNum] = canvas;
      return canvas;

    } catch (err) {
      console.error('PdfHandler: Error rendering page ' + pageNum + ' at high res', err);
      return null;
    }
  },

  /* ═══════════════════════════════════════════
   *  CROP & POSITION
   * ═══════════════════════════════════════════ */
  async showCropForPage(pageNum) {
    const cropArea = document.getElementById('cropArea');
    if (!cropArea || !this.pdfDoc) return;

    this.crop.pageNum = pageNum;
    this.crop.zoom = 100;
    this.crop.offsetX = 0;
    this.crop.offsetY = 0;

    // Reset zoom slider
    const zoomSlider = document.getElementById('cropZoom');
    const zoomValue = document.getElementById('zoomValue');
    if (zoomSlider) zoomSlider.value = 100;
    if (zoomValue) zoomValue.textContent = '100%';

    cropArea.style.display = 'block';

    // Render the page at medium resolution for the crop canvas
    await this.renderCropCanvas();
  },

  async renderCropCanvas() {
    const cropCanvasEl = document.getElementById('cropCanvas');
    if (!cropCanvasEl || !this.pdfDoc || !this.crop.pageNum) return;

    try {
      const page = await this.pdfDoc.getPage(this.crop.pageNum);

      // Target display size for the crop canvas (screen pixels)
      const displayWidth = 500;
      const baseScale = displayWidth / page.getViewport({ scale: 1 }).width;
      const zoomFactor = this.crop.zoom / 100;
      const scale = baseScale * zoomFactor;

      const viewport = page.getViewport({ scale: scale });

      // Set canvas size to viewport
      cropCanvasEl.width = viewport.width;
      cropCanvasEl.height = viewport.height;
      cropCanvasEl.style.cursor = 'grab';

      const ctx = cropCanvasEl.getContext('2d');

      // Clear
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, cropCanvasEl.width, cropCanvasEl.height);

      // Apply offset (translate)
      ctx.save();
      ctx.translate(this.crop.offsetX, this.crop.offsetY);

      await page.render({
        canvasContext: ctx,
        viewport: viewport
      }).promise;

      ctx.restore();

      // Store rendered canvas for potential use
      this.crop.renderedCanvas = cropCanvasEl;

    } catch (err) {
      console.error('PdfHandler: Error rendering crop canvas', err);
    }
  },

  /* ═══════════════════════════════════════════
   *  UTILITY HELPERS
   * ═══════════════════════════════════════════ */
  showSection(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'block';
  },

  hideSection(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  },

  escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  },

  showToast(message, duration) {
    // Delegate to PrintEngine if available, otherwise fallback
    if (typeof PrintEngine !== 'undefined' && PrintEngine.showToast) {
      PrintEngine.showToast(message, duration);
    } else {
      console.log('PdfHandler Toast:', message);
    }
  }
};

/* ═══════════════════════════════════════════════
 *  AUTO-INIT ON DOM READY
 * ═══════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  PdfHandler.init();
});
