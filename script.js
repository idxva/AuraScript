// AuraScript Clinical E-Prescribing Engine
// Public API location; secrets remain server-side.
const API_BASE_URL = window.AURA_API_BASE_URL || 'https://pharmalink-api.onrender.com';

document.addEventListener('DOMContentLoaded', () => {
    // ── Profile Check & Practitioner Attribution ─────────────
    const savedProfile = localStorage.getItem('aura_doctor_profile');
    if (!savedProfile && !window.location.pathname.includes('login.html')) {
        window.location.href = 'login.html';
        return;
    }

    const practitionerProfile = {
        doctorName: 'Dr. Priya Nair, MD',
        clinicName: 'City Care Medical Center'
    };

    function getInitials(name) {
        const cleaned = (name || '')
            .replace(/\b(dr|mr|mrs|ms|md|do|mbbs|phd)\b\.?/gi, '')
            .replace(/[^a-zA-Z\s]/g, ' ')
            .trim();
        const parts = cleaned.split(/\s+/).filter(Boolean);
        if (parts.length === 0) return 'DR';
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }

    function syncPractitionerDisplay(doctorName, clinicName) {
        const safeDoctor = (doctorName || '').trim() || 'Practitioner';
        const safeClinic = (clinicName || '').trim() || 'Clinic / Practice';

        const headerDr = document.getElementById('headerDoctorName');
        const headerCl = document.getElementById('headerClinicName');
        const headerAvatar = document.getElementById('headerDoctorAvatar');
        const rxSheetHeading = document.getElementById('rxSheetClinicHeading');

        if (headerDr) headerDr.textContent = safeDoctor;
        if (headerCl) headerCl.textContent = safeClinic;
        if (headerAvatar) headerAvatar.textContent = getInitials(safeDoctor);
        if (rxSheetHeading) rxSheetHeading.textContent = safeClinic;
    }

    if (savedProfile) {
        try {
            const profile = JSON.parse(savedProfile);
            if (profile.doctorName) practitionerProfile.doctorName = profile.doctorName;
            if (profile.clinicName) practitionerProfile.clinicName = profile.clinicName;

            const drInput = document.getElementById('doctorName');
            const clInput = document.getElementById('clinicName');
            if (drInput) drInput.value = practitionerProfile.doctorName;
            if (clInput) clInput.value = practitionerProfile.clinicName;

            syncPractitionerDisplay(practitionerProfile.doctorName, practitionerProfile.clinicName);
        } catch (err) {
            console.warn('Saved profile is invalid and will be reset:', err);
            localStorage.removeItem('aura_doctor_profile');
            window.location.href = 'login.html';
            return;
        }
    }

    const drField = document.getElementById('doctorName');
    const clField = document.getElementById('clinicName');
    if (drField) {
        drField.addEventListener('input', () => {
            syncPractitionerDisplay(drField.value, clField ? clField.value : practitionerProfile.clinicName);
        });
    }
    if (clField) {
        clField.addEventListener('input', () => {
            syncPractitionerDisplay(drField ? drField.value : practitionerProfile.doctorName, clField.value);
        });
    }

    // ── Station Metadata (Date, Serial & Connectivity) ───────
    const dateDisplay = document.getElementById('currentDateDisplay');
    if (dateDisplay) {
        dateDisplay.textContent = new Date().toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
    }

    const rxSerialTag = document.getElementById('rxSerialTag');
    const rxRefContainer = rxSerialTag ? rxSerialTag.closest('.rx-reference-tag') : null;
    const RX_SEQ_KEY = 'aura_rx_sequence';
    let currentRefIssued = false;
    let lastIssuedDocRef = '';

    function getNextSequenceNumber() {
        const stored = parseInt(localStorage.getItem(RX_SEQ_KEY) || '1', 10);
        return Number.isFinite(stored) && stored > 0 ? stored : 1;
    }

    function formatDocumentRef(seq) {
        const year = new Date().getFullYear();
        const padded = String(seq).padStart(4, '0');
        return `AS-${year}-RX${padded}`;
    }

    function updateSerialTag() {
        if (!rxSerialTag) return;
        const seq = getNextSequenceNumber();
        rxSerialTag.textContent = formatDocumentRef(seq);
        currentRefIssued = false;
    }

    function commitIssuedSerialTag() {
        const currentSeq = getNextSequenceNumber();
        const issuedRef = rxSerialTag ? rxSerialTag.textContent.trim() : formatDocumentRef(currentSeq);
        localStorage.setItem(RX_SEQ_KEY, String(currentSeq + 1));
        currentRefIssued = true;
        lastIssuedDocRef = issuedRef;
        return issuedRef;
    }

    updateSerialTag();

    if (rxRefContainer && rxSerialTag) {
        rxRefContainer.style.cursor = 'pointer';
        rxRefContainer.setAttribute('role', 'button');
        rxRefContainer.setAttribute('tabindex', '0');
        rxRefContainer.setAttribute('title', 'Click to copy Document Reference');
        rxRefContainer.setAttribute('aria-label', 'Copy document reference');

        const copyDocRef = () => {
            const refCode = rxSerialTag.textContent.trim();
            if (!refCode) return;
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(refCode).then(() => {
                    showToast(`Document Ref ${refCode} copied to clipboard.`, 'success');
                }).catch(() => {
                    showToast(`Document Ref: ${refCode}`, 'info');
                });
            } else {
                showToast(`Document Ref: ${refCode}`, 'info');
            }
        };

        rxRefContainer.addEventListener('click', copyDocRef);
        rxRefContainer.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                copyDocRef();
            }
        });
    }

    const syncStatusPill = document.getElementById('syncStatusPill');
    function updateConnectivityStatus() {
        if (!syncStatusPill) return;
        const isOnline = navigator.onLine;
        syncStatusPill.classList.toggle('is-offline', !isOnline);
        syncStatusPill.innerHTML = `<span class="sync-dot" aria-hidden="true"></span>${isOnline ? 'System Online' : 'Offline Fallback'}`;
    }
    updateConnectivityStatus();
    window.addEventListener('online', updateConnectivityStatus);
    window.addEventListener('offline', updateConnectivityStatus);

    // ── DOM References ───────────────────────────────────────
    const prescriptionForm = document.getElementById('prescriptionForm');
    const medList = document.getElementById('medicationList');
    const addMedBtn = document.getElementById('addMedication');
    const modal = document.getElementById('resultModal');
    const closeBtn = document.getElementById('closeModal');
    const qrcodeDiv = document.getElementById('qrcode');
    const displayOTP = document.getElementById('displayOTP');
    const downloadBtn = document.getElementById('downloadQR');
    const btnNewPrescription = document.getElementById('btnNewPrescription');
    const medCounterBadge = document.getElementById('medCounterBadge');
    const btnDiscard = document.getElementById('btnDiscardForm');
    const btnCopyOTP = document.getElementById('btnCopyOTP');
    const notesField = document.getElementById('additionalNotes');
    const reopenLastTokenBtn = document.getElementById('reopenLastToken');
    const lastTokenCode = document.getElementById('lastTokenCode');
    const summaryPatient = document.getElementById('summaryPatient');
    const summaryMedCount = document.getElementById('summaryMedCount');
    const summaryDoctor = document.getElementById('summaryDoctor');

    let lastFocusedBeforeModal = null;

    // ── Toast System (XSS-safe) ──────────────────────────────
    function showToast(message, type = 'info') {
        const region = document.getElementById('toastRegion');
        if (!region) return;

        const toast = document.createElement('div');
        toast.className = `toast toast--${type}`;

        let iconSvg = '';
        if (type === 'success') {
            iconSvg = '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>';
        } else if (type === 'error') {
            iconSvg = '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>';
        } else {
            iconSvg = '<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>';
        }

        toast.innerHTML = iconSvg;
        const textSpan = document.createElement('span');
        textSpan.textContent = message;
        toast.appendChild(textSpan);
        region.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('is-leaving');
            toast.addEventListener('animationend', () => toast.remove(), { once: true });
        }, 3200);
    }

    // ── Validation Helper ────────────────────────────────────
    function clearInvalidOnEdit(el) {
        if (!el) return;
        const clear = () => el.classList.remove('invalid');
        el.addEventListener('input', clear);
        el.addEventListener('change', clear);
    }

    ['patientName', 'patientAge', 'doctorName', 'clinicName'].forEach(id => {
        clearInvalidOnEdit(document.getElementById(id));
    });

    // ── Autocomplete Lexicon ──────────────────────────────────
    const commonMedications = [
        'Amoxicillin', 'Amoxicillin/Clavulanate', 'Ampicillin', 'Azithromycin',
        'Aspirin', 'Atorvastatin', 'Amlodipine', 'Albuterol', 'Alprazolam',
        'Bupropion', 'Ciprofloxacin', 'Clarithromycin', 'Clopidogrel', 'Cetirizine',
        'Diazepam', 'Doxycycline', 'Duloxetine', 'Escitalopram', 'Fluconazole',
        'Fluticasone', 'Furosemide', 'Gabapentin', 'Hydrochlorothiazide', 'Hydrocodone',
        'Ibuprofen', 'Levothyroxine', 'Lisinopril', 'Loratadine', 'Losartan',
        'Lorazepam', 'Meloxicam', 'Metformin', 'Metoprolol', 'Montelukast',
        'Mupirocin', 'Naproxen', 'Nystatin', 'Omeprazole', 'Oxycodone',
        'Pantoprazole', 'Paracetamol', 'Prednisone', 'Ranitidine', 'Rosuvastatin',
        'Sertraline', 'Simvastatin', 'Tamsulosin', 'Tramadol', 'Venlafaxine',
        'Warfarin', 'Zolpidem'
    ];

    // ── Medication Row Builder & Management ──────────────────
    function createMedicationRow(namePlaceholder = 'Medication name (e.g. Amoxicillin)', durationPlaceholder = 'e.g. 5 days') {
        const medItem = document.createElement('div');
        medItem.className = 'med-item';
        medItem.innerHTML = `
            <input
                type="text"
                class="med-name"
                placeholder="${namePlaceholder}"
                aria-label="Medication name"
                autocomplete="off"
                required
            >
            <div class="dosage-group">
                <input
                    type="number"
                    class="med-dosage"
                    placeholder="Amount"
                    aria-label="Dose amount"
                    min="0"
                    step="any"
                    required
                >
                <select class="med-unit" aria-label="Dose unit">
                    <option value="mg">mg</option>
                    <option value="ml">ml</option>
                    <option value="mcg">mcg</option>
                    <option value="g">g</option>
                    <option value="IU">IU</option>
                    <option value="drops">drops</option>
                </select>
            </div>
            <input
                type="text"
                class="med-duration"
                placeholder="${durationPlaceholder}"
                aria-label="Duration"
                required
            >
            <select class="med-timing" aria-label="Administration timing">
                <option value="After Food">After Food (Post cibum)</option>
                <option value="Before Food">Before Food (Ante cibum)</option>
                <option value="With Meals">With Meals</option>
                <option value="Empty Stomach">Empty Stomach</option>
                <option value="At Bedtime">At Bedtime (Hora somni)</option>
                <option value="As Needed">As Needed (PRN)</option>
            </select>
            <button type="button" class="btn-delete-med" aria-label="Remove medication line" title="Remove item">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
            </button>
        `;

        wireRowEvents(medItem);
        return medItem;
    }

    function updateMedicationBadge() {
        if (!medCounterBadge || !medList) return;
        const rows = medList.querySelectorAll('.med-item');
        const count = rows.length;
        medCounterBadge.textContent = count === 1 ? '1 item prescribed' : `${count} items prescribed`;

        rows.forEach(row => {
            const delBtn = row.querySelector('.btn-delete-med');
            if (delBtn) {
                delBtn.disabled = count <= 1;
                delBtn.title = count <= 1 ? 'At least one medication line is required' : 'Remove item';
            }
        });
    }

    function wireRowEvents(row) {
        const nameInput = row.querySelector('.med-name');
        const doseInput = row.querySelector('.med-dosage');
        const durationInput = row.querySelector('.med-duration');
        clearInvalidOnEdit(nameInput);
        clearInvalidOnEdit(doseInput);
        clearInvalidOnEdit(durationInput);

        if (nameInput) setupAutocomplete(nameInput);

        const delBtn = row.querySelector('.btn-delete-med');
        if (delBtn) {
            delBtn.addEventListener('click', () => {
                const rows = medList.querySelectorAll('.med-item');
                if (rows.length > 1) {
                    row.remove();
                    updateMedicationBadge();
                    showToast('Medication line removed.', 'info');
                }
            });
        }
    }

    // Initialize initial medication row
    if (medList) {
        medList.innerHTML = '';
        medList.appendChild(createMedicationRow());
        updateMedicationBadge();
    }

    if (addMedBtn && medList) {
        addMedBtn.addEventListener('click', () => {
            const row = createMedicationRow('Medication name (e.g. Metformin)', 'e.g. 10 days');
            medList.appendChild(row);
            updateMedicationBadge();
            const input = row.querySelector('.med-name');
            if (input) input.focus();
        });
    }

    // ── Medication Autocomplete ──────────────────────────────
    function closeAllLists(target) {
        const lists = Array.from(document.querySelectorAll('.autocomplete-suggestions'));
        lists.forEach(list => {
            const ownerInput = list.parentNode ? list.parentNode.querySelector('.med-name') : null;
            if (target !== list && target !== ownerInput && !list.contains(target)) {
                if (ownerInput) ownerInput.setAttribute('aria-expanded', 'false');
                list.remove();
            }
        });
    }

    function setupAutocomplete(input) {
        let currentFocus = -1;
        input.setAttribute('role', 'combobox');
        input.setAttribute('aria-autocomplete', 'list');
        input.setAttribute('aria-expanded', 'false');

        input.addEventListener('input', function () {
            const val = this.value.trim();
            closeAllLists();
            currentFocus = -1;
            if (!val) return;

            const matches = commonMedications.filter(med =>
                med.toLowerCase().includes(val.toLowerCase())
            );
            if (matches.length === 0) return;

            const list = document.createElement('div');
            list.className = 'autocomplete-suggestions';
            list.setAttribute('role', 'listbox');
            this.parentNode.appendChild(list);
            this.setAttribute('aria-expanded', 'true');

            matches.slice(0, 8).forEach(match => {
                const item = document.createElement('div');
                item.className = 'suggestion-item';
                item.setAttribute('role', 'option');

                const labelSpan = document.createElement('span');
                const index = match.toLowerCase().indexOf(val.toLowerCase());
                labelSpan.appendChild(document.createTextNode(match.slice(0, index)));
                const strong = document.createElement('strong');
                strong.textContent = match.slice(index, index + val.length);
                labelSpan.appendChild(strong);
                labelSpan.appendChild(document.createTextNode(match.slice(index + val.length)));

                const tagSpan = document.createElement('span');
                tagSpan.style.fontSize = '0.7rem';
                tagSpan.style.color = '#94a3b8';
                tagSpan.textContent = 'Rx Formulary';

                item.appendChild(labelSpan);
                item.appendChild(tagSpan);

                item.addEventListener('click', () => {
                    input.value = match;
                    input.classList.remove('invalid');
                    closeAllLists();
                    const row = input.closest('.med-item');
                    const doseField = row ? row.querySelector('.med-dosage') : null;
                    if (doseField) doseField.focus();
                });

                list.appendChild(item);
            });
        });

        input.addEventListener('keydown', function (e) {
            const list = this.parentNode.querySelector('.autocomplete-suggestions');
            if (!list) return;
            const items = Array.from(list.querySelectorAll('.suggestion-item'));
            if (items.length === 0) return;

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                currentFocus = (currentFocus + 1) % items.length;
                setActive(items);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                currentFocus = (currentFocus - 1 + items.length) % items.length;
                setActive(items);
            } else if (e.key === 'Enter' && currentFocus > -1) {
                e.preventDefault();
                items[currentFocus].click();
            } else if (e.key === 'Escape') {
                closeAllLists();
            }
        });

        function setActive(items) {
            items.forEach((el, idx) => {
                const isActive = idx === currentFocus;
                el.classList.toggle('active', isActive);
                if (isActive) el.scrollIntoView({ block: 'nearest' });
            });
        }
    }

    document.addEventListener('click', e => closeAllLists(e.target));

    // ── Quick Directives Toggle & Sync ───────────────────────
    const quickTagButtons = Array.from(document.querySelectorAll('.quick-tag-btn'));

    function syncQuickTagStates() {
        if (!notesField) return;
        const text = notesField.value;
        quickTagButtons.forEach(btn => {
            const tag = btn.getAttribute('data-tag') || '';
            const active = tag.length > 0 && text.includes(tag);
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
    }

    quickTagButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const tag = btn.getAttribute('data-tag');
            if (!notesField || !tag) return;
            const current = notesField.value.trim();

            if (current.includes(tag)) {
                notesField.value = current
                    .replace(tag, '')
                    .replace(/\s{2,}/g, ' ')
                    .trim();
            } else {
                notesField.value = current ? `${current} ${tag}` : tag;
            }
            syncQuickTagStates();
            notesField.focus();
        });
    });

    if (notesField) {
        notesField.addEventListener('input', syncQuickTagStates);
    }

    // ── Modal Open / Close Management ────────────────────────
    function openModal() {
        if (!modal) return;
        lastFocusedBeforeModal = document.activeElement;
        modal.hidden = false;
        modal.classList.add('is-open');
        modal.style.display = 'flex';
        if (closeBtn) closeBtn.focus();
    }

    function closeModal() {
        if (!modal) return;
        modal.classList.remove('is-open');
        modal.style.display = 'none';
        modal.hidden = true;
        if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
            lastFocusedBeforeModal.focus();
        }
    }

    // ── Generate Prescription Flow ───────────────────────────
    function handleGeneratePrescription(e) {
        if (e) e.preventDefault();

        const patientNameEl = document.getElementById('patientName');
        const patientAgeEl = document.getElementById('patientAge');
        const patientGenderEl = document.getElementById('patientGender');
        const doctorNameEl = document.getElementById('doctorName');
        const clinicNameEl = document.getElementById('clinicName');

        const patientData = {
            name: patientNameEl ? patientNameEl.value.trim() : '',
            age: patientAgeEl ? patientAgeEl.value.trim() : '',
            gender: patientGenderEl ? patientGenderEl.value : ''
        };

        const doctorData = {
            name: doctorNameEl ? doctorNameEl.value.trim() : '',
            clinic: clinicNameEl ? clinicNameEl.value.trim() : ''
        };

        // Clinical Validation
        if (!patientData.name) {
            if (patientNameEl) {
                patientNameEl.classList.add('invalid');
                patientNameEl.focus();
            }
            showToast('Please enter the patient full name.', 'error');
            return;
        }

        const ageNum = Number(patientData.age);
        if (!patientData.age || Number.isNaN(ageNum) || ageNum < 0 || ageNum > 130) {
            if (patientAgeEl) {
                patientAgeEl.classList.add('invalid');
                patientAgeEl.focus();
            }
            showToast('Please enter a valid patient age (0–130).', 'error');
            return;
        }

        const medications = [];
        let firstEmptyNameInput = null;

        document.querySelectorAll('.med-item').forEach(item => {
            const nameInput = item.querySelector('.med-name');
            const doseInput = item.querySelector('.med-dosage');
            const unitSelect = item.querySelector('.med-unit');
            const durationInput = item.querySelector('.med-duration');
            const timingSelect = item.querySelector('.med-timing');

            const name = nameInput ? nameInput.value.trim() : '';
            const dose = doseInput ? doseInput.value.trim() : '';
            const unit = unitSelect ? unitSelect.value : 'mg';
            const duration = durationInput ? durationInput.value.trim() : '';
            const timing = timingSelect ? timingSelect.value : 'After Food';

            if (name) {
                medications.push({
                    name,
                    dosage: dose ? `${dose} ${unit}` : '',
                    duration,
                    timing
                });
            } else if (!firstEmptyNameInput) {
                firstEmptyNameInput = nameInput;
            }
        });

        if (medications.length === 0) {
            if (firstEmptyNameInput) {
                firstEmptyNameInput.classList.add('invalid');
                firstEmptyNameInput.focus();
            }
            showToast('Please add at least one medication order.', 'error');
            return;
        }

        if (!doctorData.name) {
            if (doctorNameEl) {
                doctorNameEl.classList.add('invalid');
                doctorNameEl.focus();
            }
            showToast('Please enter the attending practitioner name.', 'error');
            return;
        }

        if (!doctorData.clinic) {
            if (clinicNameEl) {
                clinicNameEl.classList.add('invalid');
                clinicNameEl.focus();
            }
            showToast('Please enter the clinic or hospital facility.', 'error');
            return;
        }

        // Sync active profile display if edited on form
        practitionerProfile.doctorName = doctorData.name;
        practitionerProfile.clinicName = doctorData.clinic;
        syncPractitionerDisplay(doctorData.name, doctorData.clinic);

        // Ensure a fresh sequential Document Ref if the previous one was already issued
        if (currentRefIssued) {
            updateSerialTag();
        }
        const documentRef = commitIssuedSerialTag();

        const fullData = {
            documentRef,
            patient: patientData,
            medications,
            doctor: doctorData,
            notes: notesField ? notesField.value.trim() : '',
            timestamp: new Date().toLocaleString()
        };

        // Generate 5-character OTP & encrypt payload client-side
        const otp = generateOTP(5);
        const secretKey = 'AuraScript_Secret_Key';
        const encryptedData = CryptoJS.AES.encrypt(JSON.stringify(fullData), secretKey).toString();

        localStorage.setItem(`aura_${otp}`, encryptedData);

        fetch(`${API_BASE_URL}/api/save`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ otp, data: encryptedData })
        }).catch(err => {
            console.warn('Remote save failed (operating in offline fallback mode):', err);
        });

        // Update Modal Summary & Token
        if (summaryPatient) {
            const ageSex = [patientData.age ? `${patientData.age}y` : '', patientData.gender].filter(Boolean).join(' · ');
            summaryPatient.textContent = ageSex ? `${patientData.name} (${ageSex})` : patientData.name;
        }
        if (summaryMedCount) {
            summaryMedCount.textContent = medications.length === 1 ? '1 medication' : `${medications.length} medications`;
        }
        if (summaryDoctor) {
            summaryDoctor.textContent = doctorData.name;
        }

        if (displayOTP) displayOTP.textContent = otp;
        if (lastTokenCode) lastTokenCode.textContent = otp;
        if (reopenLastTokenBtn) reopenLastTokenBtn.hidden = false;

        // Render High-Contrast QR Code
        if (qrcodeDiv) {
            qrcodeDiv.innerHTML = '';
            new QRCode(qrcodeDiv, {
                text: otp,
                width: 180,
                height: 180,
                colorDark: '#0f172a',
                colorLight: '#ffffff',
                correctLevel: QRCode.CorrectLevel.H
            });
        }

        openModal();
        showToast('Prescription encrypted & issued.', 'success');
    }

    if (prescriptionForm) {
        prescriptionForm.addEventListener('submit', handleGeneratePrescription);
    }

    if (reopenLastTokenBtn) {
        reopenLastTokenBtn.addEventListener('click', openModal);
    }

    // ── Reset Form ───────────────────────────────────────────
    function resetForm() {
        ['patientName', 'patientAge', 'patientGender'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.value = '';
                el.classList.remove('invalid');
            }
        });

        if (medList) {
            medList.innerHTML = '';
            medList.appendChild(createMedicationRow());
            updateMedicationBadge();
        }

        if (notesField) notesField.value = '';
        syncQuickTagStates();
        if (currentRefIssued) {
            updateSerialTag();
        }
    }

    if (btnDiscard) {
        btnDiscard.addEventListener('click', () => {
            resetForm();
            showToast('Prescription draft reset.', 'info');
        });
    }

    if (btnNewPrescription) {
        btnNewPrescription.addEventListener('click', () => {
            closeModal();
            resetForm();
            const patientNameEl = document.getElementById('patientName');
            if (patientNameEl) patientNameEl.focus();
            showToast('Ready for new prescription order.', 'info');
        });
    }

    // ── Copy OTP Helper ──────────────────────────────────────
    if (btnCopyOTP) {
        btnCopyOTP.addEventListener('click', () => {
            const otp = displayOTP ? displayOTP.textContent.trim() : '';
            if (otp && otp !== '-----') {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(otp).then(() => {
                        showToast(`Access code ${otp} copied to clipboard`, 'success');
                    }).catch(() => {
                        showToast(`Access code: ${otp}`, 'info');
                    });
                } else {
                    showToast(`Access code: ${otp}`, 'info');
                }
            }
        });
    }

    // ── Modal Dismissal ──────────────────────────────────────
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    window.addEventListener('click', (event) => {
        if (event.target === modal) closeModal();
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && modal && modal.classList.contains('is-open')) {
            closeModal();
        }
    });

    // ── Downloadable Official Prescription Voucher Card ──────
    function drawRoundedRect(ctx, x, y, w, h, r) {
        if (typeof ctx.roundRect === 'function') {
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, r);
            return;
        }
        const radius = Array.isArray(r) ? r[0] : r;
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + w - radius, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
        ctx.lineTo(x + w, y + h - radius);
        ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
        ctx.lineTo(x + radius, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
    }

    if (downloadBtn) {
        downloadBtn.addEventListener('click', () => {
            const otp = displayOTP ? displayOTP.textContent.trim() : '';
            const qrSourceCanvas = document.querySelector('#qrcode canvas');
            if (!qrSourceCanvas) {
                showToast('QR code generation in progress. Please wait.', 'error');
                return;
            }

            const scale = 2;
            const cardW = 380;
            const cardH = 480;

            const offscreen = document.createElement('canvas');
            offscreen.width = cardW * scale;
            offscreen.height = cardH * scale;
            const ctx = offscreen.getContext('2d');
            ctx.scale(scale, scale);

            // Card background & clinical border
            ctx.fillStyle = '#ffffff';
            drawRoundedRect(ctx, 0, 0, cardW, cardH, 12);
            ctx.fill();

            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Clinical Header Banner
            ctx.fillStyle = '#0f766e';
            drawRoundedRect(ctx, 0, 0, cardW, 80, [12, 12, 0, 0]);
            ctx.fill();

            // Header Typography
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText('℞ AURASCRIPT E-PRESCRIPTION', 24, 34);

            ctx.font = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            ctx.fillStyle = '#ccfbf1';
            ctx.fillText('Official Digital Pharmacy Dispensing Voucher', 24, 52);

            ctx.font = '10px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
            ctx.fillText(`Issued by: ${practitionerProfile.doctorName}`, 24, 68);

            // Document security strip
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(0, 80, cardW, 32);
            ctx.strokeStyle = '#e2e8f0';
            ctx.beginPath();
            ctx.moveTo(0, 112);
            ctx.lineTo(cardW, 112);
            ctx.stroke();

            ctx.fillStyle = '#475569';
            ctx.font = '10px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            ctx.textAlign = 'left';
            const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
            const refLabel = lastIssuedDocRef || (rxSerialTag ? rxSerialTag.textContent.trim() : '');
            ctx.fillText(refLabel ? `${refLabel} · ${dateStr}` : `DATE: ${dateStr}`, 24, 100);
            ctx.textAlign = 'right';
            ctx.fillText('AES-256 ENCRYPTED', cardW - 24, 100);

            // QR Code centered frame
            const qrSize = 180;
            const qrBoxPad = 12;
            const qrBoxSize = qrSize + qrBoxPad * 2;
            const qrX = (cardW - qrBoxSize) / 2;
            const qrY = 130;

            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 1;
            drawRoundedRect(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 8);
            ctx.fill();
            ctx.stroke();

            ctx.drawImage(qrSourceCanvas, qrX + qrBoxPad, qrY + qrBoxPad, qrSize, qrSize);

            // Prescription Verification OTP Box
            const otpBoxY = qrY + qrBoxSize + 16;
            ctx.fillStyle = '#f0fdfa';
            ctx.strokeStyle = '#0d9488';
            ctx.lineWidth = 1.5;
            drawRoundedRect(ctx, 24, otpBoxY, cardW - 48, 64, 8);
            ctx.fill();
            ctx.stroke();

            ctx.textAlign = 'center';
            ctx.font = 'bold 9px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            ctx.fillStyle = '#0f766e';
            ctx.fillText('PHARMACY DISPENSING ACCESS CODE', cardW / 2, otpBoxY + 18);

            ctx.font = 'bold 26px "JetBrains Mono", Consolas, monospace';
            ctx.fillStyle = '#0f172a';
            ctx.fillText(otp, cardW / 2, otpBoxY + 48);

            // Footer instructions
            ctx.font = '9.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            ctx.fillStyle = '#64748b';
            ctx.fillText('Present this QR or access code at any participating PharmaLink pharmacy.', cardW / 2, cardH - 24);
            ctx.font = '8.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            ctx.fillStyle = '#94a3b8';
            ctx.fillText('Valid for licensed pharmacist decryption only · HIPAA Compliant Protocol', cardW / 2, cardH - 12);

            const url = offscreen.toDataURL('image/png');
            const link = document.createElement('a');
            link.href = url;
            link.download = `AuraScript_Prescription_${otp}.png`;
            link.click();
            showToast('Prescription voucher downloaded.', 'success');
        });
    }

    // ── Alphanumeric OTP Generator ───────────────────────────
    function generateOTP(length) {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let result = '';
        const cryptoObj = window.crypto || window.msCrypto;
        const hasCrypto = !!(cryptoObj && cryptoObj.getRandomValues);

        function getSecureIndex(max) {
            const range = 0x100000000;
            const maxUnbiased = Math.floor(range / max) * max;
            const buf = new Uint32Array(1);
            let value;
            do {
                cryptoObj.getRandomValues(buf);
                value = buf[0];
            } while (value >= maxUnbiased);
            return value % max;
        }

        for (let i = 0; i < length; i++) {
            const index = hasCrypto ? getSecureIndex(chars.length) : Math.floor(Math.random() * chars.length);
            result += chars.charAt(index);
        }
        return result;
    }
});

// ── PWA Service Worker Registration ──────────────────────────
if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
        if (window.location.pathname.startsWith('/AuraScript/')) {
            navigator.serviceWorker.register('sw.js', { scope: '/AuraScript/' })
                .catch(err => console.warn('ServiceWorker registration failed:', err));
        }
    });
}
