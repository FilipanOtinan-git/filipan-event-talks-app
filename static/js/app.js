/**
 * BQ Pulse - Application Frontend Logic
 */

document.addEventListener('DOMContentLoaded', () => {
    // State management
    let state = {
        releases: [],
        selectedUpdate: null,
        activeFilter: 'all',
        searchQuery: ''
    };

    // DOM Elements
    const elements = {
        refreshBtn: document.getElementById('refreshBtn'),
        refreshIcon: document.getElementById('refreshIcon'),
        syncStatus: document.getElementById('syncStatus'),
        statusText: document.getElementById('statusText'),
        searchInput: document.getElementById('searchInput'),
        clearSearch: document.getElementById('clearSearch'),
        filterPills: document.getElementById('filterPills'),
        skeletonLoader: document.getElementById('skeletonLoader'),
        entriesContainer: document.getElementById('entriesContainer'),
        emptyState: document.getElementById('emptyState'),
        resetFiltersBtn: document.getElementById('resetFiltersBtn'),
        
        // Floating Action Bar
        floatingActionBar: document.getElementById('floatingActionBar'),
        selectedCountText: document.getElementById('selectedCountText'),
        barTweetBtn: document.getElementById('barTweetBtn'),
        barCopyBtn: document.getElementById('barCopyBtn'),
        barClearBtn: document.getElementById('barClearBtn'),
        
        // Tweet Modal
        tweetModal: document.getElementById('tweetModal'),
        modalCloseBtn: document.getElementById('modalCloseBtn'),
        tweetTextarea: document.getElementById('tweetTextarea'),
        charCounter: document.getElementById('charCounter'),
        mockupTweetText: document.getElementById('mockupTweetText'),
        copyTweetBtn: document.getElementById('copyTweetBtn'),
        publishTweetBtn: document.getElementById('publishTweetBtn'),
        
        // Toast
        toastNotification: document.getElementById('toastNotification'),
        toastMessage: document.getElementById('toastMessage')
    };

    // Initialize application
    init();

    function init() {
        fetchReleases(false);
        setupEventListeners();
    }

    // ----------------------------------------------------
    // API Fetch & Rendering
    // ----------------------------------------------------
    async function fetchReleases(forceRefresh = false) {
        showLoader(true);
        clearSelection();

        const url = `/api/releases${forceRefresh ? '?refresh=true' : ''}`;
        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const payload = await response.json();
            
            if (payload.status === 'success') {
                state.releases = payload.data;
                updateSyncStatus(payload.source, payload.last_fetched);
                renderFeed();
                showToast(forceRefresh ? 'Feed refreshed successfully!' : 'Feed loaded.');
            } else {
                throw new Error(payload.message || 'Unknown error fetching data');
            }
        } catch (error) {
            console.error('Failed to load release notes:', error);
            showToast('Error: Failed to fetch release notes.', true);
            updateSyncStatusError();
            if (state.releases.length === 0) {
                showEmptyState(true);
            }
        } finally {
            showLoader(false);
        }
    }

    function showLoader(show) {
        if (show) {
            elements.skeletonLoader.style.display = 'block';
            elements.entriesContainer.style.display = 'none';
            elements.emptyState.style.display = 'none';
            elements.refreshBtn.classList.add('spinning');
            elements.refreshBtn.disabled = true;
            elements.syncStatus.classList.add('loading');
            elements.statusText.textContent = 'Syncing notes...';
        } else {
            elements.skeletonLoader.style.display = 'none';
            elements.entriesContainer.style.display = 'block';
            elements.refreshBtn.classList.remove('spinning');
            elements.refreshBtn.disabled = false;
            elements.syncStatus.classList.remove('loading');
        }
    }

    function updateSyncStatus(source, timeStr) {
        const sourceLabel = source === 'cache' ? 'Cached' : 'Synced';
        // Extract time only for display
        const timeOnly = timeStr.split(' ')[1] || timeStr;
        elements.statusText.textContent = `${sourceLabel} at ${timeOnly}`;
    }

    function updateSyncStatusError() {
        elements.statusText.textContent = 'Connection Error';
    }

    function renderFeed() {
        elements.entriesContainer.innerHTML = '';
        
        let visibleEntriesCount = 0;
        
        state.releases.forEach((entry, entryIndex) => {
            // Filter sub-updates
            const filteredSubs = entry.sub_updates.filter(sub => {
                // Category Filter check
                if (state.activeFilter !== 'all' && sub.type.toLowerCase() !== state.activeFilter.toLowerCase()) {
                    return false;
                }
                
                // Search query check
                if (state.searchQuery) {
                    const query = state.searchQuery.toLowerCase();
                    const textMatch = sub.content_text.toLowerCase().includes(query);
                    const typeMatch = sub.type.toLowerCase().includes(query);
                    const dateMatch = entry.date.toLowerCase().includes(query);
                    return textMatch || typeMatch || dateMatch;
                }
                
                return true;
            });
            
            if (filteredSubs.length > 0) {
                visibleEntriesCount++;
                
                // Create group container for this date
                const dateGroup = document.createElement('div');
                dateGroup.className = 'date-group';
                
                // Group header
                const dateHeader = document.createElement('h3');
                dateHeader.className = 'date-header';
                dateHeader.innerHTML = `
                    <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                        <line x1="16" y1="2" x2="16" y2="6"></line>
                        <line x1="8" y1="2" x2="8" y2="6"></line>
                        <line x1="3" y1="10" x2="21" y2="10"></line>
                    </svg>
                    <span>${entry.date}</span>
                `;
                dateGroup.appendChild(dateHeader);
                
                // Updates Grid
                const grid = document.createElement('div');
                grid.className = 'date-updates-grid';
                
                filteredSubs.forEach((sub, subIndex) => {
                    const card = document.createElement('div');
                    const typeClass = `type-${sub.type.toLowerCase()}`;
                    card.className = `update-card ${typeClass}`;
                    
                    // Unique element ID
                    const cardId = `update-${entryIndex}-${subIndex}`;
                    card.id = cardId;
                    
                    // Metadata storage
                    const updateData = {
                        id: cardId,
                        date: entry.date,
                        type: sub.type,
                        text: sub.content_text,
                        link: entry.link
                    };
                    
                    card.dataset.info = JSON.stringify(updateData);
                    
                    const isSelected = state.selectedUpdate && state.selectedUpdate.id === cardId;
                    if (isSelected) {
                        card.classList.add('selected');
                    }
                    
                    card.innerHTML = `
                        <div class="card-header-bar">
                            <span class="card-type-badge">${sub.type}</span>
                            <div class="selection-check">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                                    <polyline points="20 6 9 17 4 12"></polyline>
                                </svg>
                            </div>
                        </div>
                        <div class="card-body">
                            ${sub.content_html}
                        </div>
                        <button class="card-tweet-action" aria-label="Share update on X" title="Share on X">
                            <svg viewBox="0 0 24 24" fill="currentColor">
                                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                            </svg>
                        </button>
                    `;
                    
                    // Card Click Event (Toggle Selection)
                    card.addEventListener('click', (e) => {
                        // If user clicked the inline tweet button or a link inside, handle that separately
                        if (e.target.closest('.card-tweet-action') || e.target.closest('a')) {
                            return;
                        }
                        toggleCardSelection(card, updateData);
                    });
                    
                    // Quick Tweet Button Event
                    const tweetBtn = card.querySelector('.card-tweet-action');
                    tweetBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        openTweetComposer(updateData);
                    });
                    
                    grid.appendChild(card);
                });
                
                dateGroup.appendChild(grid);
                elements.entriesContainer.appendChild(dateGroup);
            }
        });
        
        showEmptyState(visibleEntriesCount === 0);
    }

    function showEmptyState(isEmpty) {
        if (isEmpty) {
            elements.entriesContainer.style.display = 'none';
            elements.emptyState.style.display = 'flex';
        } else {
            elements.entriesContainer.style.display = 'block';
            elements.emptyState.style.display = 'none';
        }
    }

    // ----------------------------------------------------
    // Selection Management
    // ----------------------------------------------------
    function toggleCardSelection(cardElement, updateData) {
        if (state.selectedUpdate && state.selectedUpdate.id === updateData.id) {
            // Clicked already selected card -> Deselect
            clearSelection();
        } else {
            // Clear current selected card if any
            if (state.selectedUpdate) {
                const prevSelected = document.getElementById(state.selectedUpdate.id);
                if (prevSelected) prevSelected.classList.remove('selected');
            }
            
            // Select new card
            state.selectedUpdate = updateData;
            cardElement.classList.add('selected');
            
            // Show action bar
            elements.selectedCountText.textContent = `1 ${updateData.type} Selected`;
            elements.floatingActionBar.classList.add('visible');
        }
    }

    function clearSelection() {
        if (state.selectedUpdate) {
            const selectedElem = document.getElementById(state.selectedUpdate.id);
            if (selectedElem) selectedElem.classList.remove('selected');
        }
        state.selectedUpdate = null;
        elements.floatingActionBar.classList.remove('visible');
    }

    // ----------------------------------------------------
    // Filtering & Searching
    // ----------------------------------------------------
    function handleSearch(e) {
        state.searchQuery = e.target.value;
        if (state.searchQuery) {
            elements.clearSearch.style.display = 'block';
        } else {
            elements.clearSearch.style.display = 'none';
        }
        renderFeed();
    }

    function handleFilterClick(e) {
        const button = e.target.closest('.filter-pill');
        if (!button) return;
        
        // Remove active class from all pills
        const pills = elements.filterPills.querySelectorAll('.filter-pill');
        pills.forEach(p => {
            p.classList.remove('active');
            p.setAttribute('aria-selected', 'false');
        });
        
        // Set clicked pill active
        button.classList.add('active');
        button.setAttribute('aria-selected', 'true');
        
        state.activeFilter = button.dataset.filter;
        renderFeed();
    }

    // ----------------------------------------------------
    // Tweet Generation & Composer Modal
    // ----------------------------------------------------
    function generateTweetText(update, templateType) {
        const link = update.link || "https://cloud.google.com/bigquery/docs/release-notes";
        const type = update.type;
        const date = update.date;
        let bodyText = update.text;
        
        // Clean up spaces
        bodyText = bodyText.replace(/\s+/g, ' ').trim();
        
        if (templateType === 'short') {
            const prefix = "New in #BigQuery: ";
            const suffix = ` ${link}`;
            const maxBodyLen = 280 - prefix.length - suffix.length;
            if (bodyText.length > maxBodyLen) {
                bodyText = bodyText.substring(0, maxBodyLen - 3) + "...";
            }
            return `${prefix}${bodyText}${suffix}`;
        } else if (templateType === 'formal') {
            const prefix = "Google Cloud announced a new update for #BigQuery: ";
            const suffix = `\n\nDetails: ${link}\n#DataEngineering`;
            const maxBodyLen = 280 - prefix.length - suffix.length;
            if (bodyText.length > maxBodyLen) {
                bodyText = bodyText.substring(0, maxBodyLen - 3) + "...";
            }
            return `${prefix}${bodyText}${suffix}`;
        } else {
            // Default template
            const prefix = `📢 BigQuery Update (${date})\n[${type}]: `;
            const suffix = `\n\nDetails: ${link}\n#BigQuery #GoogleCloud`;
            const maxBodyLen = 280 - prefix.length - suffix.length;
            if (bodyText.length > maxBodyLen) {
                bodyText = bodyText.substring(0, maxBodyLen - 3) + "...";
            }
            return `${prefix}${bodyText}${suffix}`;
        }
    }

    function openTweetComposer(updateData) {
        state.selectedUpdate = updateData;
        
        // Set active card selection style if not already selected
        const cardElement = document.getElementById(updateData.id);
        if (cardElement && (!state.selectedUpdate || state.selectedUpdate.id !== updateData.id)) {
            toggleCardSelection(cardElement, updateData);
        }

        // Initialize modal template
        const activeTemplatePill = document.querySelector('.template-pill.active');
        const templateType = activeTemplatePill ? activeTemplatePill.dataset.template : 'default';
        
        const draftText = generateTweetText(updateData, templateType);
        elements.tweetTextarea.value = draftText;
        updateCharCount(draftText.length);
        
        // Update Live Preview Mockup
        elements.mockupTweetText.textContent = draftText;
        
        // Show modal
        elements.tweetModal.style.display = 'flex';
        // Add open class after display block for transition
        setTimeout(() => elements.tweetModal.classList.add('open'), 10);
    }

    function closeTweetComposer() {
        elements.tweetModal.classList.remove('open');
        setTimeout(() => {
            elements.tweetModal.style.display = 'none';
        }, 300);
    }

    function updateCharCount(length) {
        elements.charCounter.textContent = `${length} / 280`;
        
        elements.charCounter.classList.remove('warning', 'danger');
        if (length > 280) {
            elements.charCounter.classList.add('danger');
        } else if (length > 250) {
            elements.charCounter.classList.add('warning');
        }
    }

    function handleModalTemplateClick(e) {
        const pill = e.target.closest('.template-pill');
        if (!pill) return;
        
        const pills = document.querySelectorAll('.template-pill');
        pills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        
        const templateType = pill.dataset.template;
        const newDraft = generateTweetText(state.selectedUpdate, templateType);
        elements.tweetTextarea.value = newDraft;
        updateCharCount(newDraft.length);
        elements.mockupTweetText.textContent = newDraft;
    }

    function handleTextareaInput(e) {
        const text = e.target.value;
        updateCharCount(text.length);
        elements.mockupTweetText.textContent = text;
    }

    function copyToClipboard(text, successMsg = 'Copied to clipboard!') {
        navigator.clipboard.writeText(text).then(() => {
            showToast(successMsg);
        }).catch(err => {
            console.error('Could not copy text: ', err);
            showToast('Failed to copy to clipboard', true);
        });
    }

    function handlePublishTweet() {
        const tweetText = elements.tweetTextarea.value;
        if (tweetText.length > 280) {
            if (!confirm('Your tweet exceeds 280 characters. Proceed anyway?')) {
                return;
            }
        }
        
        const encodedText = encodeURIComponent(tweetText);
        const twitterUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
        window.open(twitterUrl, '_blank', 'width=550,height=420');
        closeTweetComposer();
    }

    // ----------------------------------------------------
    // Toast Notification System
    // ----------------------------------------------------
    let toastTimeout;
    function showToast(message, isError = false) {
        clearTimeout(toastTimeout);
        
        elements.toastMessage.textContent = message;
        elements.toastNotification.style.display = 'block';
        
        if (isError) {
            elements.toastNotification.style.borderColor = 'var(--color-deprecated)';
            elements.toastNotification.style.boxShadow = 'var(--shadow-lg), 0 0 15px hsla(5, 85%, 60%, 0.2)';
        } else {
            elements.toastNotification.style.borderColor = 'var(--accent-cyan)';
            elements.toastNotification.style.boxShadow = 'var(--shadow-lg), 0 0 15px hsla(186, 95%, 48%, 0.2)';
        }
        
        toastTimeout = setTimeout(() => {
            elements.toastNotification.style.display = 'none';
        }, 3000);
    }

    // ----------------------------------------------------
    // Event Listeners Configuration
    // ----------------------------------------------------
    function setupEventListeners() {
        // Refresh Feed
        elements.refreshBtn.addEventListener('click', () => fetchReleases(true));
        
        // Search Input
        elements.searchInput.addEventListener('input', handleSearch);
        elements.clearSearch.addEventListener('click', () => {
            elements.searchInput.value = '';
            state.searchQuery = '';
            elements.clearSearch.style.display = 'none';
            renderFeed();
        });
        
        // Filter pills
        elements.filterPills.addEventListener('click', handleFilterClick);
        
        // Reset filters button
        elements.resetFiltersBtn.addEventListener('click', () => {
            elements.searchInput.value = '';
            state.searchQuery = '';
            elements.clearSearch.style.display = 'none';
            
            const pills = elements.filterPills.querySelectorAll('.filter-pill');
            pills.forEach(p => p.classList.remove('active'));
            document.getElementById('filter-all').classList.add('active');
            state.activeFilter = 'all';
            
            renderFeed();
        });
        
        // Floating Action Bar Events
        elements.barClearBtn.addEventListener('click', clearSelection);
        
        elements.barCopyBtn.addEventListener('click', () => {
            if (state.selectedUpdate) {
                copyToClipboard(state.selectedUpdate.text, 'Update text copied!');
            }
        });
        
        elements.barTweetBtn.addEventListener('click', () => {
            if (state.selectedUpdate) {
                openTweetComposer(state.selectedUpdate);
            }
        });
        
        // Modal Events
        elements.modalCloseBtn.addEventListener('click', closeTweetComposer);
        
        // Close modal on click outside content
        elements.tweetModal.addEventListener('click', (e) => {
            if (e.target === elements.tweetModal) {
                closeTweetComposer();
            }
        });
        
        // Close modal on Escape keypress
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && elements.tweetModal.classList.contains('open')) {
                closeTweetComposer();
            }
        });
        
        // Modal Template pills
        document.querySelector('.template-pills').addEventListener('click', handleModalTemplateClick);
        
        // Textarea Sync
        elements.tweetTextarea.addEventListener('input', handleTextareaInput);
        
        // Modal Action buttons
        elements.copyTweetBtn.addEventListener('click', () => {
            copyToClipboard(elements.tweetTextarea.value, 'Tweet copy draft saved!');
        });
        
        elements.publishTweetBtn.addEventListener('click', handlePublishTweet);
    }
});
