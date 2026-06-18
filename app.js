/* ============================================================
   Jharkhand Ration Card Maker — app.js
   Complete application logic: form binding, live preview,
   tab navigation, family members, barcode, save/load, etc.
   ============================================================ */

const App = {
  /* ── state ─────────────────────────────────────────────── */
  currentPreview: 'front',
  cardColors: { green: '#388E3C', red: '#D32F2F', yellow: '#FBC02D' },
  selectedColor: 'green',
  maxMembers: 12,

  /* ── bootstrap ─────────────────────────────────────────── */
  init() {
    this.cacheDOM();
    this.bindEvents();
    this.addMemberRow();          // start with 1 empty row
    this.applyTheme('dark');      // dark is default
    this.updatePreview();
  },

  /* ── DOM references ────────────────────────────────────── */
  cacheDOM() {
    // Tabs
    this.navLinks        = document.querySelectorAll('.nav-link[data-tab]');
    this.tabPanels       = document.querySelectorAll('.tab-panel');

    // Mobile menu
    this.mobileMenuBtn   = document.getElementById('mobileMenuBtn');
    this.mobileNav       = document.getElementById('mobileNav');

    // Theme
    this.themeToggle     = document.getElementById('themeToggle');

    // Form inputs
    this.rcNumber        = document.getElementById('rcNumber');
    this.cardType        = document.getElementById('cardType');
    this.colorRadios     = document.querySelectorAll("input[name='cardColor']");
    this.district        = document.getElementById('district');
    this.block           = document.getElementById('block');
    this.village         = document.getElementById('village');
    this.fpsName         = document.getElementById('fpsName');
    this.scheme          = document.getElementById('scheme');
    this.holderName      = document.getElementById('holderName');
    this.fatherName      = document.getElementById('fatherName');
    this.aadhaarMain     = document.getElementById('aadhaarMain');
    this.mobile          = document.getElementById('mobile');
    this.address         = document.getElementById('address');

    // Members table
    this.membersBody     = document.getElementById('membersBody');
    this.btnAddMember    = document.getElementById('btnAddMember');

    // Preview
    this.previewWrapper  = document.getElementById('previewWrapper');
    this.prevTabs        = document.querySelectorAll('.prev-tab[data-preview]');
    this.currentSize     = document.getElementById('currentSize');

    // Action buttons
    this.btnSaveForm     = document.getElementById('btnSaveForm');
    this.btnLoadSaved    = document.getElementById('btnLoadSaved');
    this.btnClearForm    = document.getElementById('btnClearForm');
    this.btnGenerateCard = document.getElementById('btnGenerateCard');

    // Toast
    this.toastContainer  = document.getElementById('toastContainer');

    // Modal
    this.modalOverlay    = document.getElementById('modalOverlay');
    this.modalClose      = document.getElementById('modalClose');
    this.modalBody       = document.getElementById('modalBody');
  },

  /* ── event wiring ──────────────────────────────────────── */
  bindEvents() {
    /* Tab navigation */
    this.navLinks.forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        this.switchTab(link.dataset.tab);
      });
    });

    /* Mobile menu */
    if (this.mobileMenuBtn) {
      this.mobileMenuBtn.addEventListener('click', () => this.toggleMobileMenu());
    }

    /* Theme toggle */
    if (this.themeToggle) {
      this.themeToggle.addEventListener('click', () => this.toggleTheme());
    }

    /* Form inputs → live preview */
    const textInputs = [
      this.rcNumber, this.cardType, this.district, this.block,
      this.village, this.fpsName, this.scheme, this.holderName,
      this.fatherName, this.aadhaarMain, this.mobile, this.address
    ];
    textInputs.forEach(el => {
      if (!el) return;
      el.addEventListener('input', () => this.updatePreview());
      el.addEventListener('change', () => this.updatePreview());
    });

    /* Card colour radios */
    this.colorRadios.forEach(radio => {
      radio.addEventListener('change', () => {
        this.selectedColor = radio.value;
        this.updatePreview();
      });
    });

    /* Add member */
    if (this.btnAddMember) {
      this.btnAddMember.addEventListener('click', () => this.addMemberRow());
    }

    /* Preview tabs */
    this.prevTabs.forEach(btn => {
      btn.addEventListener('click', () => {
        this.currentPreview = btn.dataset.preview;
        this.prevTabs.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.updatePreviewVisibility();
        this.updateSizeLabel();
      });
    });

    /* Save / Load / Clear */
    if (this.btnSaveForm)     this.btnSaveForm.addEventListener('click', () => this.saveForm());
    if (this.btnLoadSaved)    this.btnLoadSaved.addEventListener('click', () => this.loadForm());
    if (this.btnClearForm)    this.btnClearForm.addEventListener('click', () => this.clearForm());

    /* Generate */
    if (this.btnGenerateCard) this.btnGenerateCard.addEventListener('click', () => this.generateCard());

    /* Modal close */
    if (this.modalClose)   this.modalClose.addEventListener('click', () => this.closeModal());
    if (this.modalOverlay) this.modalOverlay.addEventListener('click', (e) => {
      if (e.target === this.modalOverlay) this.closeModal();
    });
  },

  /* ============================================================
     1. TAB NAVIGATION
     ============================================================ */
  switchTab(tabId) {
    /* Nav links */
    this.navLinks.forEach(link => {
      link.classList.toggle('active', link.dataset.tab === tabId);
    });
    /* Panels */
    this.tabPanels.forEach(panel => {
      const match = panel.id === 'tab' + tabId.charAt(0).toUpperCase() + tabId.slice(1);
      if (match) {
        panel.classList.add('active');
        panel.style.display = '';
      } else {
        panel.classList.remove('active');
        panel.style.display = 'none';
      }
    });

    /* Close mobile nav if open */
    if (this.mobileNav) this.mobileNav.classList.remove('open');
  },

  /* ============================================================
     2. MOBILE MENU
     ============================================================ */
  toggleMobileMenu() {
    if (this.mobileNav) this.mobileNav.classList.toggle('open');
  },

  /* ============================================================
     3. THEME TOGGLE
     ============================================================ */
  toggleTheme() {
    const isDark = document.body.classList.contains('dark');
    this.applyTheme(isDark ? 'light' : 'dark');
  },

  applyTheme(mode) {
    if (mode === 'dark') {
      document.body.classList.add('dark');
      document.body.classList.remove('light');
    } else {
      document.body.classList.remove('dark');
      document.body.classList.add('light');
    }
    if (this.themeToggle) {
      this.themeToggle.innerHTML = mode === 'dark'
        ? '<i class="fas fa-sun"></i>'
        : '<i class="fas fa-moon"></i>';
    }
  },

  /* ============================================================
     4. FORM DATA HELPERS
     ============================================================ */
  val(el) { return el ? el.value.trim() : ''; },

  getFormData() {
    return {
      rcNumber:    this.val(this.rcNumber),
      cardType:    this.val(this.cardType),
      cardColor:   this.selectedColor,
      district:    this.val(this.district),
      block:       this.val(this.block),
      village:     this.val(this.village),
      fpsName:     this.val(this.fpsName),
      scheme:      this.val(this.scheme),
      holderName:  this.val(this.holderName),
      fatherName:  this.val(this.fatherName),
      aadhaarMain: this.val(this.aadhaarMain),
      mobile:      this.val(this.mobile),
      address:     this.val(this.address),
      members:     this.getMembersData()
    };
  },

  getMembersData() {
    const rows = this.membersBody ? this.membersBody.querySelectorAll('tr') : [];
    const members = [];
    rows.forEach((row, i) => {
      const inputs = row.querySelectorAll('input, select');
      members.push({
        serial:   i + 1,
        name:     inputs[0] ? inputs[0].value.trim() : '',
        relation: inputs[1] ? inputs[1].value : '',
        gender:   inputs[2] ? inputs[2].value : '',
        age:      inputs[3] ? inputs[3].value.trim() : '',
        aadhaar:  inputs[4] ? inputs[4].value.trim() : ''
      });
    });
    return members;
  },

  /* ============================================================
     5. FAMILY MEMBERS DYNAMIC TABLE
     ============================================================ */
  addMemberRow() {
    if (!this.membersBody) return;
    const rowCount = this.membersBody.querySelectorAll('tr').length;
    if (rowCount >= this.maxMembers) {
      this.showToast('अधिकतम ' + this.maxMembers + ' सदस्य जोड़ सकते हैं', 'error');
      return;
    }
    const serial = rowCount + 1;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="serial-cell">${serial}</td>
      <td><input type="text" class="form-input member-name" placeholder="नाम दर्ज करें"></td>
      <td>
        <select class="form-input member-relation">
          <option value="मुखिया">मुखिया</option>
          <option value="पत्नी">पत्नी</option>
          <option value="पुत्र">पुत्र</option>
          <option value="पुत्री">पुत्री</option>
          <option value="पिता">पिता</option>
          <option value="माता">माता</option>
          <option value="भाई">भाई</option>
          <option value="बहन">बहन</option>
          <option value="अन्य">अन्य</option>
        </select>
      </td>
      <td>
        <select class="form-input member-gender">
          <option value="पुरुष">पुरुष</option>
          <option value="स्त्री">स्त्री</option>
        </select>
      </td>
      <td><input type="number" class="form-input member-age" placeholder="उम्र" min="0" max="120"></td>
      <td><input type="text" class="form-input member-aadhaar" placeholder="आधार नं." maxlength="12"></td>
      <td>
        <button type="button" class="btn-delete-member" title="हटाएं">
          <i class="fas fa-trash-alt"></i>
        </button>
      </td>
    `;

    /* Delete handler */
    tr.querySelector('.btn-delete-member').addEventListener('click', () => {
      tr.remove();
      this.renumberMembers();
      this.updatePreview();
    });

    /* Live preview on member field change */
    tr.querySelectorAll('input, select').forEach(inp => {
      inp.addEventListener('input', () => this.updatePreview());
      inp.addEventListener('change', () => this.updatePreview());
    });

    this.membersBody.appendChild(tr);
    this.updatePreview();
  },

  renumberMembers() {
    if (!this.membersBody) return;
    this.membersBody.querySelectorAll('tr').forEach((row, i) => {
      const cell = row.querySelector('.serial-cell');
      if (cell) cell.textContent = i + 1;
    });
  },

  /* ============================================================
     6. CARD PREVIEW RENDERING
     ============================================================ */
  updatePreview() {
    if (!this.previewWrapper) return;
    const d = this.getFormData();
    const color = this.cardColors[d.cardColor] || this.cardColors.green;

    this.previewWrapper.innerHTML = `
      ${this.renderFront(d, color)}
      ${this.renderBack(d, color)}
      ${this.renderInnerLeft(d, color)}
      ${this.renderInnerRight(d, color)}
      ${this.renderMonth(d, color)}
    `;

    this.updatePreviewVisibility();
    this.renderBarcodes(d.rcNumber);
  },

  updatePreviewVisibility() {
    if (!this.previewWrapper) return;
    const views = this.previewWrapper.querySelectorAll('.card-view');
    views.forEach(v => {
      v.style.display = v.dataset.view === this.currentPreview ? 'block' : 'none';
    });
  },

  updateSizeLabel() {
    if (!this.currentSize) return;
    if (this.currentPreview === 'month') {
      this.currentSize.textContent = '11 × 15.4 cm (Landscape)';
    } else {
      this.currentSize.textContent = '15.6 × 11.3 cm';
    }
  },

  /* helper: escape HTML */
  esc(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  },

  /* ── FRONT CARD ───────────────────────────────────────── */
  renderFront(d, color) {
    return `
    <div class="card-view" data-view="front">
      <div class="card-preview-front" style="
        width:156mm;height:113mm;border:2px solid ${color};
        position:relative;background:#fff;color:#000;
        font-family:'Noto Sans Devanagari',sans-serif;
        padding:3mm;box-sizing:border-box;overflow:hidden;">

        <!-- Top header -->
        <div style="text-align:center;border-bottom:1px solid #000;padding-bottom:2mm;">
          <div style="font-size:16pt;font-weight:bold;color:${color};">राशन कार्ड</div>
          <div style="font-size:7pt;">खाद्य, सार्वजनिक वितरण एवं उपभोक्ता मामले विभाग</div>
          <div style="font-size:6.5pt;color:#555;">झारखण्ड सरकार</div>
        </div>

        <!-- Two‑column layout -->
        <div style="display:flex;gap:3mm;margin-top:2mm;">
          <!-- Left column: Emblem -->
          <div style="flex:0 0 30mm;text-align:center;">
            <div style="width:25mm;height:25mm;border:1px solid #999;border-radius:50%;
                        display:flex;align-items:center;justify-content:center;margin:0 auto;">
              <span style="font-size:20pt;">🏛️</span>
            </div>
            <div style="font-size:6pt;margin-top:1mm;color:#555;">झारखण्ड</div>
          </div>

          <!-- Right column: Details -->
          <div style="flex:1;font-size:8pt;">
            <div style="font-weight:bold;text-align:center;">राष्ट्रीय खाद्य सुरक्षा अधिनियम</div>
            <div style="text-align:center;font-size:7pt;margin-top:1mm;">
              ${this.esc(d.scheme || '—')} — ${this.esc(d.district || '—')}
            </div>

            <div style="margin-top:3mm;border:1px solid #000;padding:1mm 2mm;font-size:7pt;">
              Ration Card No./ राशन कार्ड संख्या: <strong>${this.esc(d.rcNumber || '—')}</strong>
            </div>

            <div style="margin-top:2mm;border:1px solid #000;padding:1mm 2mm;font-size:7pt;">
              कार्डधारी का नाम: <strong>${this.esc(d.holderName || '—')}</strong>
            </div>

            <div style="margin-top:2mm;border:1px solid #000;padding:1mm 2mm;font-size:7pt;">
              पिता / पति का नाम: <strong>${this.esc(d.fatherName || '—')}</strong>
            </div>

            <div style="margin-top:2mm;display:flex;gap:2mm;">
              <div style="flex:1;border:1px solid #000;padding:1mm 2mm;font-size:7pt;">
                कार्ड का प्रकार: <strong>${this.esc(d.cardType || '—')}</strong>
              </div>
              <div style="flex:1;border:1px solid #000;padding:1mm 2mm;font-size:7pt;">
                सदस्य संख्या: <strong>${d.members.length}</strong>
              </div>
            </div>

            <div style="margin-top:2mm;display:flex;gap:2mm;">
              <div style="flex:1;border:1px solid #000;padding:1mm 2mm;font-size:7pt;">
                ब्लॉक: <strong>${this.esc(d.block || '—')}</strong>
              </div>
              <div style="flex:1;border:1px solid #000;padding:1mm 2mm;font-size:7pt;">
                गांव / शहर: <strong>${this.esc(d.village || '—')}</strong>
              </div>
            </div>
          </div>
        </div>

        <!-- Barcode at bottom -->
        <div style="position:absolute;bottom:3mm;left:3mm;right:3mm;text-align:center;">
          <svg class="barcode-front"></svg>
        </div>
      </div>
    </div>`;
  },

  /* ── BACK CARD ────────────────────────────────────────── */
  renderBack(d, color) {
    /* Build member rows — up to 8, pad with empty rows */
    let memberRows = '';
    const maxRows = 8;
    for (let i = 0; i < maxRows; i++) {
      const m = d.members[i];
      if (m) {
        memberRows += `
          <tr>
            <td style="border:1px solid #000;padding:1mm;text-align:center;">${m.serial}</td>
            <td style="border:1px solid #000;padding:1mm;">${this.esc(m.name)}</td>
            <td style="border:1px solid #000;padding:1mm;text-align:center;">${this.esc(m.relation)}</td>
            <td style="border:1px solid #000;padding:1mm;text-align:center;">${this.esc(m.gender)}</td>
            <td style="border:1px solid #000;padding:1mm;text-align:center;">${this.esc(m.age)}</td>
            <td style="border:1px solid #000;padding:1mm;">${this.esc(m.aadhaar)}</td>
          </tr>`;
      } else {
        memberRows += `
          <tr>
            <td style="border:1px solid #000;padding:1mm;text-align:center;">${i + 1}</td>
            <td style="border:1px solid #000;padding:1mm;">&nbsp;</td>
            <td style="border:1px solid #000;padding:1mm;">&nbsp;</td>
            <td style="border:1px solid #000;padding:1mm;">&nbsp;</td>
            <td style="border:1px solid #000;padding:1mm;">&nbsp;</td>
            <td style="border:1px solid #000;padding:1mm;">&nbsp;</td>
          </tr>`;
      }
    }

    return `
    <div class="card-view" data-view="back">
      <div class="card-preview-back" style="
        width:156mm;height:113mm;border:2px solid ${color};
        position:relative;background:#fff;color:#000;
        font-family:'Noto Sans Devanagari',sans-serif;
        padding:3mm;box-sizing:border-box;overflow:hidden;">

        <div style="text-align:center;font-size:8pt;font-weight:bold;border-bottom:1px solid #000;padding:2mm;">
          अपवर्जन / समावेशन मानव<br>के आलोक में पारिवारिक सूची
        </div>

        <div style="font-size:7pt;padding:1mm;border-bottom:1px solid #000;">
          Ration Card No.: <strong>${this.esc(d.rcNumber || '—')}</strong>
          &nbsp;&nbsp;|&nbsp;&nbsp;
          कार्डधारी: <strong>${this.esc(d.holderName || '—')}</strong>
        </div>

        <table style="width:100%;border-collapse:collapse;font-size:7pt;margin-top:1mm;">
          <thead>
            <tr style="background:#f5f5f5;">
              <th style="border:1px solid #000;padding:1mm;width:5mm;">क्र.</th>
              <th style="border:1px solid #000;padding:1mm;">पूरा नाम</th>
              <th style="border:1px solid #000;padding:1mm;width:14mm;">सम्बन्ध</th>
              <th style="border:1px solid #000;padding:1mm;width:12mm;">लिंग</th>
              <th style="border:1px solid #000;padding:1mm;width:10mm;">उम्र</th>
              <th style="border:1px solid #000;padding:1mm;">आधार नं.</th>
            </tr>
          </thead>
          <tbody>
            ${memberRows}
          </tbody>
        </table>

        <!-- Barcode at bottom -->
        <div style="position:absolute;bottom:3mm;left:3mm;right:3mm;text-align:center;">
          <svg class="barcode-back"></svg>
        </div>
      </div>
    </div>`;
  },

  /* ── INNER LEFT ───────────────────────────────────────── */
  renderInnerLeft(d, color) {
    const row = (label, value) =>
      `<tr>
        <td style="border:1px solid #000;padding:1.5mm 2mm;font-size:7pt;font-weight:bold;width:35%;background:#fafafa;">${label}</td>
        <td style="border:1px solid #000;padding:1.5mm 2mm;font-size:7pt;">${this.esc(value || '—')}</td>
      </tr>`;

    return `
    <div class="card-view" data-view="inner-left">
      <div class="card-preview-inner-left" style="
        width:156mm;height:113mm;border:2px solid ${color};
        position:relative;background:#fff;color:#000;
        font-family:'Noto Sans Devanagari',sans-serif;
        padding:3mm;box-sizing:border-box;overflow:hidden;">

        <div style="text-align:center;font-weight:bold;font-size:9pt;border-bottom:1px solid #000;padding-bottom:2mm;color:${color};">
          विस्तृत विवरण — राशन कार्ड
        </div>
        <div style="text-align:center;font-size:7pt;padding:1mm 0;border-bottom:1px solid #000;">
          Ration Card No.: <strong>${this.esc(d.rcNumber || '—')}</strong>
        </div>

        <table style="width:100%;border-collapse:collapse;margin-top:2mm;">
          ${row('मुखिया का नाम', d.holderName)}
          ${row('पिता / पति का नाम', d.fatherName)}
          ${row('आधार संख्या', d.aadhaarMain)}
          ${row('मोबाइल नंबर', d.mobile)}
          ${row('पता', d.address)}
          ${row('जिला', d.district)}
          ${row('प्रखण्ड', d.block)}
          ${row('गांव / शहर', d.village)}
          ${row('कार्ड का प्रकार', d.cardType)}
          ${row('योजना', d.scheme)}
          ${row('उचित मूल्य दुकान', d.fpsName)}
          ${row('सदस्य संख्या', String(d.members.length))}
        </table>

        <!-- Signature area -->
        <div style="position:absolute;bottom:3mm;left:3mm;right:3mm;display:flex;justify-content:space-between;font-size:7pt;">
          <div style="text-align:center;">
            <div style="border-top:1px solid #000;width:30mm;margin:0 auto;"></div>
            कार्डधारी के हस्ताक्षर
          </div>
          <div style="text-align:center;">
            <div style="border-top:1px solid #000;width:30mm;margin:0 auto;"></div>
            अधिकृत अधिकारी
          </div>
        </div>
      </div>
    </div>`;
  },

  /* ── INNER RIGHT ──────────────────────────────────────── */
  renderInnerRight(d, color) {
    const rules = [
      'यह राशन कार्ड झारखण्ड सरकार द्वारा जारी किया गया है।',
      'इस कार्ड का उपयोग केवल अधिकृत उचित मूल्य दुकान से राशन प्राप्त करने के लिए किया जा सकता है।',
      'कार्डधारी को प्रतिमाह निर्धारित तिथि पर राशन लेना आवश्यक है।',
      'कार्ड में किसी भी प्रकार की काट-छांट या परिवर्तन करना दंडनीय अपराध है।',
      'कार्ड खो जाने पर तुरंत संबंधित अधिकारी को सूचित करें।',
      'कार्ड का हस्तांतरण या अन्य व्यक्ति द्वारा उपयोग वर्जित है।',
      'परिवार में किसी सदस्य की मृत्यु, विवाह या अन्य परिवर्तन होने पर कार्ड को अपडेट कराएं।',
      'डीलर द्वारा राशन देने से मना करने पर शिकायत दर्ज कराएं।',
      'राशन की गुणवत्ता खराब होने पर तुरंत सूचित करें।',
      'कार्ड को सुरक्षित रखें और गीला या क्षतिग्रस्त न होने दें।',
      'राशन कार्ड एक कानूनी दस्तावेज है, इसका दुरुपयोग दंडनीय है।',
      'शिकायत के लिए टोल फ्री नंबर: 1800-345-6598 पर कॉल करें।'
    ];

    let rulesList = '';
    rules.forEach((r, i) => {
      rulesList += `<div style="margin-bottom:1.5mm;font-size:6.5pt;line-height:1.4;">
        <strong>${i + 1}.</strong> ${r}
      </div>`;
    });

    return `
    <div class="card-view" data-view="inner-right">
      <div class="card-preview-inner-right" style="
        width:156mm;height:113mm;border:2px solid ${color};
        position:relative;background:#fff;color:#000;
        font-family:'Noto Sans Devanagari',sans-serif;
        padding:3mm;box-sizing:border-box;overflow:hidden;">

        <div style="text-align:center;font-weight:bold;font-size:9pt;border-bottom:1px solid #000;padding-bottom:2mm;color:${color};">
          कार्डधारियों के लिए सामान्य सूचनाएं
        </div>
        <div style="text-align:center;font-size:7pt;margin:2mm 0 3mm;color:#555;">
          General Instructions for Card Holders
        </div>

        ${rulesList}

        <div style="position:absolute;bottom:3mm;left:3mm;right:3mm;text-align:center;font-size:6pt;color:#999;border-top:1px solid #ddd;padding-top:2mm;">
          खाद्य, सार्वजनिक वितरण एवं उपभोक्ता मामले विभाग — झारखण्ड सरकार
        </div>
      </div>
    </div>`;
  },

  /* ── MONTH PAGE ───────────────────────────────────────── */
  renderMonth(d, color) {
    const months = [
      'मार्च','अप्रैल','मई','जून','जुलाई','अगस्त',
      'सितम्बर','अक्टूबर','नवम्बर','दिसम्बर','जनवरी','फरवरी','मार्च'
    ];
    const items = ['चावल','गेहूं','चीनी','नमक','मोटा अनाज','तेल','किरासन'];

    /* Header cells */
    let headerCells = '<th style="border:1px solid #000;padding:1mm;font-size:6pt;width:16mm;background:#f0f0f0;">सामग्री</th>';
    months.forEach(m => {
      headerCells += `<th style="border:1px solid #000;padding:1mm;font-size:5.5pt;writing-mode:vertical-rl;text-orientation:mixed;height:14mm;background:#f9f9f9;">${m}</th>`;
    });

    /* Data rows */
    let bodyRows = '';
    items.forEach(item => {
      let cells = `<td style="border:1px solid #000;padding:1mm;font-size:6pt;font-weight:bold;background:#fafafa;">${item}</td>`;
      months.forEach(() => {
        cells += '<td style="border:1px solid #000;padding:1mm;min-width:7mm;">&nbsp;</td>';
      });
      bodyRows += `<tr>${cells}</tr>`;
    });

    return `
    <div class="card-view" data-view="month">
      <div class="card-preview-month" style="
        width:154mm;height:110mm;border:2px solid ${color};
        position:relative;background:#fff;color:#000;
        font-family:'Noto Sans Devanagari',sans-serif;
        padding:3mm;box-sizing:border-box;overflow:hidden;">

        <div style="text-align:center;font-weight:bold;font-size:8pt;border-bottom:1px solid #000;padding-bottom:2mm;color:${color};">
          दुकानदार का हस्ताक्षर एवं तिथि
        </div>
        <div style="font-size:6.5pt;padding:1mm 0;border-bottom:1px solid #000;">
          RC No.: <strong>${this.esc(d.rcNumber || '—')}</strong>
          &nbsp;|&nbsp; नाम: <strong>${this.esc(d.holderName || '—')}</strong>
          &nbsp;|&nbsp; दुकान: <strong>${this.esc(d.fpsName || '—')}</strong>
        </div>

        <table style="width:100%;border-collapse:collapse;margin-top:2mm;">
          <thead><tr>${headerCells}</tr></thead>
          <tbody>${bodyRows}</tbody>
        </table>

        <!-- Signature row -->
        <div style="margin-top:2mm;display:flex;justify-content:space-between;font-size:6pt;padding:0 2mm;">
          <span>कार्डधारी का अंगूठा / हस्ताक्षर</span>
          <span>दुकानदार का हस्ताक्षर</span>
        </div>
      </div>
    </div>`;
  },

  /* ============================================================
     7. BARCODE GENERATION
     ============================================================ */
  renderBarcodes(rcNumber) {
    const code = rcNumber || '0000000000';
    const opts = {
      format: 'CODE128',
      height: 25,
      width: 1,
      displayValue: true,
      fontSize: 8,
      margin: 0,
      background: 'transparent'
    };

    try {
      const front = this.previewWrapper.querySelector('.barcode-front');
      if (front && typeof JsBarcode !== 'undefined') {
        JsBarcode(front, code, opts);
      }
    } catch (e) { /* JsBarcode not loaded or invalid input */ }

    try {
      const back = this.previewWrapper.querySelector('.barcode-back');
      if (back && typeof JsBarcode !== 'undefined') {
        JsBarcode(back, code, opts);
      }
    } catch (e) { /* ignore */ }
  },

  /* ============================================================
     8. PREVIEW TAB SWITCHING  (handled in bindEvents)
     ============================================================ */

  /* ============================================================
     9. FORM SAVE / LOAD / CLEAR
     ============================================================ */
  saveForm() {
    try {
      const data = this.getFormData();
      localStorage.setItem('rcpFormData', JSON.stringify(data));
      this.showToast('फ़ॉर्म डेटा सहेजा गया!', 'success');
    } catch (e) {
      this.showToast('डेटा सहेजने में त्रुटि', 'error');
    }
  },

  loadForm() {
    try {
      const raw = localStorage.getItem('rcpFormData');
      if (!raw) {
        this.showToast('कोई सहेजा डेटा नहीं मिला', 'info');
        return;
      }
      const data = JSON.parse(raw);

      /* Restore simple fields */
      if (this.rcNumber)    this.rcNumber.value    = data.rcNumber    || '';
      if (this.cardType)    this.cardType.value    = data.cardType    || '';
      if (this.district)    this.district.value    = data.district    || '';
      if (this.block)       this.block.value       = data.block       || '';
      if (this.village)     this.village.value      = data.village     || '';
      if (this.fpsName)     this.fpsName.value     = data.fpsName     || '';
      if (this.scheme)      this.scheme.value      = data.scheme      || '';
      if (this.holderName)  this.holderName.value  = data.holderName  || '';
      if (this.fatherName)  this.fatherName.value  = data.fatherName  || '';
      if (this.aadhaarMain) this.aadhaarMain.value = data.aadhaarMain || '';
      if (this.mobile)      this.mobile.value      = data.mobile      || '';
      if (this.address)     this.address.value     = data.address     || '';

      /* Restore card colour */
      if (data.cardColor) {
        this.selectedColor = data.cardColor;
        this.colorRadios.forEach(r => {
          r.checked = (r.value === data.cardColor);
        });
      }

      /* Restore members */
      if (this.membersBody) this.membersBody.innerHTML = '';
      if (data.members && data.members.length) {
        data.members.forEach(m => {
          this.addMemberRow();
          const lastRow = this.membersBody.lastElementChild;
          const inputs = lastRow.querySelectorAll('input, select');
          if (inputs[0]) inputs[0].value = m.name     || '';
          if (inputs[1]) inputs[1].value = m.relation || 'मुखिया';
          if (inputs[2]) inputs[2].value = m.gender   || 'पुरुष';
          if (inputs[3]) inputs[3].value = m.age      || '';
          if (inputs[4]) inputs[4].value = m.aadhaar  || '';
        });
      } else {
        this.addMemberRow();
      }

      this.updatePreview();
      this.showToast('डेटा लोड किया गया!', 'success');
    } catch (e) {
      this.showToast('डेटा लोड करने में त्रुटि', 'error');
    }
  },

  clearForm() {
    const fields = [
      this.rcNumber, this.cardType, this.district, this.block,
      this.village, this.fpsName, this.scheme, this.holderName,
      this.fatherName, this.aadhaarMain, this.mobile, this.address
    ];
    fields.forEach(el => { if (el) el.value = ''; });

    /* Reset colour to green */
    this.selectedColor = 'green';
    this.colorRadios.forEach(r => { r.checked = (r.value === 'green'); });

    /* Reset members */
    if (this.membersBody) this.membersBody.innerHTML = '';
    this.addMemberRow();

    this.updatePreview();
    this.showToast('फ़ॉर्म साफ़ किया गया', 'info');
  },

  /* ============================================================
     10. CARD GENERATION (validate + finalise)
     ============================================================ */
  generateCard() {
    const d = this.getFormData();
    const missing = [];
    if (!d.rcNumber)   missing.push('राशन कार्ड नंबर');
    if (!d.holderName) missing.push('कार्डधारी का नाम');
    if (!d.district)   missing.push('जिला');
    if (!d.fatherName) missing.push('पिता / पति का नाम');

    if (missing.length) {
      this.showToast('कृपया भरें: ' + missing.join(', '), 'error');
      return;
    }

    this.updatePreview();
    this.showToast('राशन कार्ड सफलतापूर्वक तैयार हुआ!', 'success');

    /* Switch to front preview */
    this.currentPreview = 'front';
    this.prevTabs.forEach(b => b.classList.toggle('active', b.dataset.preview === 'front'));
    this.updatePreviewVisibility();
    this.updateSizeLabel();
  },

  /* ============================================================
     11. TOAST NOTIFICATIONS
     ============================================================ */
  showToast(message, type) {
    if (!this.toastContainer) return;
    type = type || 'info';

    const iconMap = {
      success: 'fa-check-circle',
      error:   'fa-exclamation-circle',
      info:    'fa-info-circle'
    };

    const toast = document.createElement('div');
    toast.className = 'toast toast-' + type;
    toast.innerHTML = `
      <i class="fas ${iconMap[type] || iconMap.info}"></i>
      <span>${this.esc(message)}</span>
    `;

    /* Slide-in */
    toast.style.animation = 'toastSlideIn 0.35s ease forwards';
    this.toastContainer.appendChild(toast);

    /* Auto-dismiss */
    setTimeout(() => {
      toast.style.animation = 'toastSlideOut 0.35s ease forwards';
      toast.addEventListener('animationend', () => toast.remove());
    }, 3000);
  },

  /* ============================================================
     12. MODAL
     ============================================================ */
  showModal(html) {
    if (!this.modalOverlay || !this.modalBody) return;
    this.modalBody.innerHTML = html;
    this.modalOverlay.classList.add('visible');
    document.body.style.overflow = 'hidden';
  },

  closeModal() {
    if (!this.modalOverlay) return;
    this.modalOverlay.classList.remove('visible');
    document.body.style.overflow = '';
  }
};

/* ── Start ──────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => App.init());
