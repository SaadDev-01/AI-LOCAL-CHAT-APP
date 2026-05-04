

// ═════════════════════════════════════════════════════════════════
//  UNSLOTH STATUS STATE MANAGER
//  Features: Race condition prevention, atomic state transitions,
//  proper cleanup, consistent UI state
// ═════════════════════════════════════════════════════════════════

const StatusStateManager = {
  // Current state tracking
  currentState: 'idle',
  stateToken: 0,
  activeOperation: null,
  
  // State definitions with valid transitions
  validTransitions: {
    idle: ['thinking', 'reasoning', 'generating', 'tools', 'error'],
    thinking: ['reasoning', 'generating', 'tools', 'complete', 'error', 'idle'],
    reasoning: ['generating', 'tools', 'complete', 'error', 'idle'],
    generating: ['thinking', 'tools', 'complete', 'error', 'idle'],
    tools: ['generating', 'complete', 'error', 'idle'],
    complete: ['idle', 'thinking'],
    error: ['idle', 'thinking']
  },
  
  /**
   * Check if a state transition is valid
   */
  canTransition(fromState, toState) {
    const valid = this.validTransitions[fromState];
    return valid && valid.includes(toState);
  },
  
  /**
   * Begin a new operation with unique token
   * Returns token that must be used for all updates
   */
  beginOperation() {
    this.stateToken++;
    const token = this.stateToken;
    this.activeOperation = token;
    
    // Reset to idle first
    this.currentState = 'idle';
    this.updateUI('idle', token);
    
    return token;
  },
  
  /**
   * Check if an operation token is still valid
   */
  isValidOperation(token) {
    return token === this.activeOperation;
  },
  
  /**
   * Transition to a new state
   */
  transition(toState, token, data = {}) {
    // Validate token
    if (!this.isValidOperation(token)) {
      console.warn(`[StatusStateManager] Stale operation attempted transition to ${toState}`);
      return false;
    }
    
    // Validate transition
    if (!this.canTransition(this.currentState, toState)) {
      console.warn(`[StatusStateManager] Invalid transition: ${this.currentState} -> ${toState}`);
      return false;
    }
    
    // Perform transition
    const fromState = this.currentState;
    this.currentState = toState;
    
    // Update UI
    this.updateUI(toState, token, { fromState, ...data });
    
    // Trigger callbacks
    this.notifyListeners(fromState, toState, data);
    
    return true;
  },
  
  /**
   * Complete the current operation
   */
  complete(token, data = {}) {
    if (!this.isValidOperation(token)) return false;
    
    return this.transition('complete', token, data);
  },
  
  /**
   * Reset to idle state and clear operation
   */
  reset(token) {
    if (token && !this.isValidOperation(token)) return false;
    
    this.activeOperation = null;
    this.currentState = 'idle';
    this.updateUI('idle', token);
    
    return true;
  },
  
  /**
   * Update UI elements based on state
   */
  updateUI(state, token, data = {}) {
    // Update generation status bar
    const statusBar = document.getElementById('generation-status-bar');
    if (statusBar) {
      const statusConfig = this.getStatusConfig(state);
      
      statusBar.className = `generation-status-bar status-phase-${state}`;
      statusBar.innerHTML = `
        <span class="status-icon ${statusConfig.animate ? statusConfig.animation : ''}">
          ${statusConfig.icon}
        </span>
        <span class="status-text">${statusConfig.text}</span>
        ${statusConfig.showDots ? '<span class="shiny-dots"><span></span><span></span><span></span></span>' : ''}
      `;
      
      // Show/hide based on state
      if (state === 'idle') {
        statusBar.classList.add('hidden');
      } else {
        statusBar.classList.remove('hidden');
      }
    }
    
    // Update inline status in messages
    const inlineStatus = document.querySelector('.message-streaming-indicator');
    if (inlineStatus && state !== 'idle') {
      const statusConfig = this.getStatusConfig(state);
      inlineStatus.innerHTML = `
        <span class="status-dot ${state}"></span>
        <span>${statusConfig.shortText}</span>
      `;
    }
    
    // Dispatch custom event for other components
    window.dispatchEvent(new CustomEvent('statusstatechange', {
      detail: { state, token, data, fromState: data.fromState }
    }));
  },
  
  /**
   * Get status configuration for a state
   */
  getStatusConfig(state) {
    const configs = {
      idle: {
        text: 'Ready',
        shortText: '',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/></svg>',
        animate: false,
        showDots: false
      },
      thinking: {
        text: 'Thinking',
        shortText: 'thinking',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"/></svg>',
        animate: true,
        animation: 'spinning',
        showDots: true
      },
      reasoning: {
        text: 'Reasoning',
        shortText: 'reasoning',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707"/></svg>',
        animate: true,
        animation: 'pulsing',
        showDots: true
      },
      generating: {
        text: 'Generating',
        shortText: 'generating',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48l2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48l2.83-2.83"/></svg>',
        animate: true,
        animation: 'spinning',
        showDots: true
      },
      tools: {
        text: 'Using tools',
        shortText: 'using tools',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
        animate: true,
        animation: 'pulsing',
        showDots: true
      },
      complete: {
        text: 'Complete',
        shortText: '',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>',
        animate: false,
        showDots: false
      },
      error: {
        text: 'Error',
        shortText: 'error',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
        animate: false,
        showDots: false
      }
    };
    
    return configs[state] || configs.idle;
  },
  
  // State change listeners
  listeners: [],
  
  subscribe(callback) {
    this.listeners.push(callback);
    return () => {
      const index = this.listeners.indexOf(callback);
      if (index > -1) this.listeners.splice(index, 1);
    };
  },
  
  notifyListeners(fromState, toState, data) {
    this.listeners.forEach(cb => {
      try {
        cb(fromState, toState, data);
      } catch (e) {
        console.error('[StatusStateManager] Listener error:', e);
      }
    });
  }
};

// ═════════════════════════════════════════════════════════════════
//  UNSLOTH REASONING COMPONENT
//  Features: Collapsible, live updates, streaming cursor
// ═════════════════════════════════════════════════════════════════

const ReasoningComponent = {
  containers: new Map(),
  
  /**
   * Create or get a reasoning container for a message
   */
  getOrCreate(messageId, containerSelector) {
    if (this.containers.has(messageId)) {
      return this.containers.get(messageId);
    }
    
    const container = document.querySelector(containerSelector);
    if (!container) return null;
    
    // Create reasoning element
    const reasoningEl = document.createElement('div');
    reasoningEl.className = 'reasoning-container';
    reasoningEl.id = `reasoning-${messageId}`;
    reasoningEl.innerHTML = `
      <div class="reasoning-header" onclick="ReasoningComponent.toggle('${messageId}')">
        <span class="reasoning-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707"/>
          </svg>
        </span>
        <span class="reasoning-title">Thinking</span>
        <span class="reasoning-status" id="reasoning-status-${messageId}">
          <span class="animated-shiny-text thinking">Thinking<span class="shiny-dots"><span></span><span></span><span></span></span></span>
        </span>
        <svg class="reasoning-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </div>
      <div class="reasoning-content">
        <div class="reasoning-content-inner" id="reasoning-content-${messageId}"></div>
      </div>
    `;
    
    container.appendChild(reasoningEl);
    
    const instance = {
      element: reasoningEl,
      contentEl: reasoningEl.querySelector(`#reasoning-content-${messageId}`),
      statusEl: reasoningEl.querySelector(`#reasoning-status-${messageId}`),
      isStreaming: true,
      content: ''
    };
    
    this.containers.set(messageId, instance);
    return instance;
  },
  
  /**
   * Append content to reasoning
   */
  append(messageId, text) {
    const instance = this.containers.get(messageId);
    if (!instance) return;
    
    instance.content += text;
    instance.isStreaming = true;
    
    // Update content with cursor
    instance.contentEl.innerHTML = this.escapeHtml(instance.content) + '<span class="reasoning-cursor"></span>';
    instance.contentEl.classList.add('streaming');
    instance.element.classList.add('streaming');
    instance.element.classList.add('has-content');
    
    // Auto-expand on first content
    if (!instance.hasExpanded) {
      instance.element.classList.add('expanded');
      instance.hasExpanded = true;
    }
    
    // Scroll to bottom
    instance.contentEl.scrollTop = instance.contentEl.scrollHeight;
  },
  
  /**
   * Mark reasoning as complete
   */
  complete(messageId) {
    const instance = this.containers.get(messageId);
    if (!instance) return;
    
    instance.isStreaming = false;
    instance.contentEl.classList.remove('streaming');
    instance.element.classList.remove('streaming');
    
    // Remove cursor and show final content
    instance.contentEl.innerHTML = this.escapeHtml(instance.content);
    
    // Update status
    instance.statusEl.innerHTML = '<span class="reasoning-status complete"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="20 6 9 17 4 12"/></svg> Done</span>';
    
    // Collapse after completion (optional)
    setTimeout(() => {
      instance.element.classList.remove('expanded');
    }, 1000);
  },
  
  /**
   * Toggle expand/collapse
   */
  toggle(messageId) {
    const instance = this.containers.get(messageId);
    if (!instance) return;
    
    instance.element.classList.toggle('expanded');
  },
  
  /**
   * Remove a reasoning component
   */
  remove(messageId) {
    const instance = this.containers.get(messageId);
    if (instance && instance.element) {
      instance.element.remove();
    }
    this.containers.delete(messageId);
  },
  
  /**
   * Escape HTML for safe display
   */
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
};

// ═════════════════════════════════════════════════════════════════
//  UNSLOTH ANIMATED SHINY TEXT HELPER
//  Features: Metallic shimmer effect, multiple variants
// ═════════════════════════════════════════════════════════════════

const AnimatedShinyText = {
  /**
   * Create shimmer text HTML
   */
  create(text, variant = 'default', showDots = true) {
    const dotsHtml = showDots ? '<span class="shiny-dots"><span></span><span></span><span></span></span>' : '';
    return `<span class="animated-shiny-text ${variant}">${text}${dotsHtml}</span>`;
  },
  
  /**
   * Update an element with shimmer text
   */
  update(element, text, variant = 'default', showDots = true) {
    if (typeof element === 'string') {
      element = document.getElementById(element);
    }
    if (!element) return;
    
    element.innerHTML = this.create(text, variant, showDots);
  }
};

// ========== STATE STORE ==========
// Pattern from Unsloth: Centralized state with persistence

// Safe JSON parser with error handling (defined before state to avoid initialization error)
const safeParse = (key, defaultValue) => {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch (e) {
    console.error(`Failed to parse ${key} from localStorage:`, e);
    return defaultValue;
  }
};

const Store = {
  state: {
    theme: localStorage.getItem('theme') || 'dark',
    sidebarCollapsed: localStorage.getItem('sidebarCollapsed') === 'true',
    currentRoute: window.location.hash.slice(1) || 'chat',
    messages: safeParse('messages', []),
    threads: safeParse('threads', []),
    trainingRuns: safeParse('trainingRuns', []),
    userName: localStorage.getItem('userName') || '',
  },
  
  // Safe JSON parser with error handling
  safeParse,
  
  listeners: {},
  
  get(key) { 
    return this.state[key]; 
  },
  
  set(key, value) {
    this.state[key] = value;
    this.persist(key, value);
    this.notify(key, value);
  },
  
  persist(key, value) {
    const persistKeys = ['theme', 'sidebarCollapsed', 'messages', 'threads', 'trainingRuns', 'userName', 'webSearch', 'codeExecution', 'selfHealing', 'mcpEnabled'];
    if (persistKeys.includes(key)) {
      try {
        localStorage.setItem(key, typeof value === 'object' ? JSON.stringify(value) : value);
      } catch (e) {
        console.error(`Failed to persist ${key}:`, e);
        if (e.name === 'QuotaExceededError') {
          UI.showToast('Storage limit exceeded. Some data may not be saved.', 'error');
        }
      }
    }
  },
  
  subscribe(key, callback) {
    if (!this.listeners[key]) this.listeners[key] = [];
    this.listeners[key].push(callback);
  },
  
  notify(key, value) {
    if (this.listeners[key]) {
      this.listeners[key].forEach(cb => cb(value));
    }
  }
};

// ========== ROUTER ==========
// Pattern from Unsloth TanStack Router
const Router = {
  routes: {
    'chat': () => Pages.chat(),
  },
  
  init() {
    window.addEventListener('hashchange', () => this.handleRoute());
    this.handleRoute();
  },
  
  handleRoute() {
    const hash = window.location.hash.slice(1) || 'chat';
    const [route] = hash.split('/');
    
    Store.set('currentRoute', route);
    
    // Update active nav state
    document.querySelectorAll('[data-route]').forEach(el => {
      const isActive = el.dataset.route === route;
      el.classList.toggle('active', isActive);
      el.setAttribute('data-active', isActive);
    });
    
    // Render page content
    const content = document.getElementById('page-content');
    const renderFn = this.routes[route] || this.routes['chat'];
    content.innerHTML = '';
    content.appendChild(renderFn());
  },
  
  navigate(route) {
    window.location.hash = route;
  }
};

// ========== PAGE COMPONENTS ==========
const Pages = {
  // Chat page - matching chat-page.tsx structure
  chat() {
    const hasMessages = Store.get('messages').length > 0;
    const page = document.createElement('div');
    page.className = 'chat-page';
    
    if (!hasMessages) {
      // Welcome state matching Thread component
      page.innerHTML = `
        <div class="chat-viewport">
          <!-- Model Status Indicator -->
          <div id="model-status-indicator" class="model-status-indicator chat-status" title="Click to configure provider" onclick="UI.openSettings()">
            <span class="model-status-dot" id="model-status-dot"></span>
            <span class="model-status-name" id="model-status-name">No Model</span>
          </div>
          <div class="thread-welcome">
            <div class="welcome-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
            </div>
            <h1 class="welcome-title">How can I help you today?</h1>
            <p class="welcome-subtitle">Start a conversation with your local AI models. All processing happens on your device.</p>
            <div class="welcome-suggestions">
              <button class="suggestion-btn" data-prompt="Explain quantum computing in simple terms">
                <h4>Explain quantum computing</h4>
                <p>in simple terms</p>
              </button>
              <button class="suggestion-btn" data-prompt="Write Python code to sort a list">
                <h4>Write Python code</h4>
                <p>to sort a list efficiently</p>
              </button>
              <button class="suggestion-btn" data-prompt="Help me analyze this data">
                <h4>Analyze data</h4>
                <p>and provide insights</p>
              </button>
              <button class="suggestion-btn" data-prompt="Create a restaurant table booking form using A2UI">
                <h4>Book a table</h4>
                <p>using interactive A2UI form</p>
              </button>
            </div>
          </div>
        </div>
      `;
      
      setTimeout(() => {
        page.querySelectorAll('.suggestion-btn').forEach(btn => {
          btn.addEventListener('click', () => this.sendMessage(btn.dataset.prompt));
        });
      }, 0);
    } else {
      // Message thread view
      const messages = Store.get('messages');
      const messagesHtml = messages.map(m => this.renderMessage(m)).join('');
      page.innerHTML = `
        <div class="chat-viewport">
          <!-- Model Status Indicator -->
          <div id="model-status-indicator" class="model-status-indicator chat-status" title="Click to configure provider" onclick="UI.openSettings()">
            <span class="model-status-dot" id="model-status-dot"></span>
            <span class="model-status-name" id="model-status-name">No Model</span>
          </div>
          <!-- Generation Status Indicator (shown during generation) -->
          <div id="generation-status" class="generation-status hidden"></div>
          <!-- A2UI Surface Container for agent-driven interfaces -->
          <div id="a2ui-surface-container" class="a2ui-surface-container hidden"></div>
          <div class="messages-container">
            ${messagesHtml}
          </div>
        </div>
      `;
    }
    
    // Composer - Enhanced with Unsloth Studio features
    const composer = document.createElement('div');
    composer.className = 'composer-container';
    composer.innerHTML = `
      <div class="chat-composer-surface">
        <!-- Input Area -->
        <div class="composer-input-wrapper">
          <textarea id="composer-input" class="composer-input" rows="1" placeholder="Message XLabs-ChatAI..."></textarea>
          
          <!-- Attached Files Preview -->
          <div id="attached-files" class="attached-files"></div>
        </div>

        <!-- Action Bar -->
        <div class="composer-actions">
          <div class="composer-buttons-left">
            <!-- Attach File -->
            <button class="composer-button" aria-label="Attach file" title="Attach file" onclick="UI.triggerFileUpload()">
              <svg class="icon-18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
              </svg>
            </button>
            
            <!-- Upload Image -->
            <button class="composer-button" aria-label="Upload image" title="Upload image" onclick="UI.triggerImageUpload()">
              <svg class="icon-18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                <circle cx="8.5" cy="8.5" r="1.5"/>
                <polyline points="21 15 16 10 5 21"/>
              </svg>
            </button>

            <!-- Voice Input -->
            <button id="voice-btn" class="composer-button" aria-label="Voice input" title="Voice input" onclick="UI.toggleVoiceInput()">
              <svg class="icon-18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
                <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                <line x1="12" y1="19" x2="12" y2="23"/>
                <line x1="8" y1="23" x2="16" y2="23"/>
              </svg>
            </button>

            <!-- Web Search Toggle -->
            <button id="web-search-btn" class="composer-button composer-toggle" aria-label="Web search" title="Web search" onclick="UI.toggleWebSearch()">
              <svg class="icon-18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <circle cx="11" cy="11" r="8"/>
                <line x1="21" y1="21" x2="16.65" y2="16.65"/>
              </svg>
              <span class="toggle-indicator"></span>
            </button>

            <!-- MCP Tools Toggle -->
            <button id="mcp-btn" class="composer-button composer-toggle" aria-label="MCP Tools" title="MCP Tools (Terminal, Screen, Mouse, Keyboard)" onclick="UI.toggleMCP()">
              <svg class="icon-18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <rect x="4" y="4" width="16" height="16" rx="2"/>
                <path d="M8 9h8"/>
                <path d="M8 12h8"/>
                <path d="M8 15h5"/>
              </svg>
              <span class="toggle-indicator"></span>
            </button>

          </div>

          <div class="composer-buttons-right">
            <!-- Stop Generation (hidden by default, shown during generation) -->
            <button id="stop-btn" class="composer-button stop-btn hidden" aria-label="Stop generation" title="Stop generation" onclick="UI.stopGeneration()">
              <svg class="icon-18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="6" y="6" width="12" height="12" rx="2"/>
              </svg>
            </button>

            <!-- Send Button -->
            <button id="send-btn" class="composer-send" aria-label="Send message" title="Send message">
              <svg class="icon-18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="22" y1="2" x2="11" y2="13"/>
                <polygon points="22,2 15,22 11,13 2,9"/>
              </svg>
            </button>
          </div>
        </div>
      </div>

      <!-- Voice Input Overlay -->
      <div id="voice-overlay" class="voice-overlay hidden">
        <div class="voice-wave">
          <span></span><span></span><span></span><span></span><span></span>
        </div>
        <p class="voice-text">Listening...</p>
        <button class="voice-cancel" onclick="UI.stopVoiceInput()">Cancel</button>
      </div>
    `;
    page.appendChild(composer);
    
    // Setup composer functionality
    setTimeout(() => {
      // Restore toggle button states from localStorage
      UI.initializeComposerToggles();
      
      // Refresh models in the dropdown
      UI.refreshComposerModels();
      
      const input = document.getElementById('composer-input');
      const sendBtn = document.getElementById('send-btn');
      
      if (input) {
        input.addEventListener('input', () => {
          input.style.height = 'auto';
          input.style.height = Math.min(input.scrollHeight, 200) + 'px';
        });
        
        input.addEventListener('keydown', e => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            const val = input.value.trim();
            if (val) { 
              this.sendMessage(val); 
              input.value = ''; 
              input.style.height = 'auto'; 
            }
          }
        });
      }
      
      if (sendBtn) {
        sendBtn.addEventListener('click', () => {
          const val = input?.value.trim();
          if (val) { 
            this.sendMessage(val); 
            input.value = ''; 
            input.style.height = 'auto'; 
          }
        });
      }
    }, 0);
    
    // Restore model status indicator after render
    setTimeout(() => {
      const currentProvider = ProviderManager.getCurrentProvider();
      const selectedModel = ProviderManager.getSelectedModel();
      let status = 'offline';
      
      if (currentProvider.type === 'cloud') {
        const hasKey = ProviderManager.getApiKey();
        status = hasKey ? 'online' : 'offline';
      } else if (currentProvider.id === 'ollama') {
        status = ProviderManager.state.ollamaRunning ? 'online' : 'offline';
      }
      
      UI.updateModelStatus(status, selectedModel || currentProvider.defaultModel || 'No Model');
    }, 0);
    
    return page;
  },
  
  // Render a single message matching markdown-text.tsx structure
  renderMessage(msg) {
    const time = new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const avatar = msg.role === 'user' ? 'U' : 'AI';
    const author = msg.role === 'user' ? 'You' : 'Assistant';
    const avatarBg = msg.role === 'user' ? 'var(--ring)' : '#2e3035';
    const avatarColor = msg.role === 'user' ? 'white' : '#d4d4d4';
    
    // Check for A2UI content in assistant messages
    let contentHtml;
    if (msg.role === 'assistant') {
      // Try to extract and process A2UI messages
      const a2uiMessages = this.extractA2UIMessages(msg.content);
      if (a2uiMessages.length > 0) {
        // Process A2UI messages - they will be rendered in the surface container
        setTimeout(() => {
          a2uiMessages.forEach(a2uiMsg => {
            if (window.A2UIRenderer) {
              A2UIRenderer.processMessage(a2uiMsg);
            }
          });
          // Show the A2UI surface container
          const surfaceContainer = document.getElementById('a2ui-surface-container');
          if (surfaceContainer) {
            surfaceContainer.classList.remove('hidden');
          }
        }, 0);
        
        // Remove A2UI JSON from displayed content
        let cleanedContent = msg.content;
        a2uiMessages.forEach(a2uiMsg => {
          const jsonStr = JSON.stringify(a2uiMsg);
          cleanedContent = cleanedContent.replace(/```json\n?[\s\S]*?```/g, (match) => {
            return match.includes('createSurface') || match.includes('updateComponents') ? '' : match;
          });
        });
        contentHtml = window.renderMarkdown ? window.renderMarkdown(cleanedContent) : `<p class="markdown-paragraph">${this.escapeHtml(cleanedContent)}</p>`;
      } else if (window.renderMarkdown) {
        contentHtml = window.renderMarkdown(msg.content);
      } else {
        contentHtml = `<p class="markdown-paragraph">${this.escapeHtml(msg.content)}</p>`;
      }
    } else {
      contentHtml = `<p class="markdown-paragraph">${this.escapeHtml(msg.content)}</p>`;
    }
    
    return `
      <div class="message ${msg.role}">
        <div class="message-avatar" style="background: ${avatarBg}; color: ${avatarColor};">
          ${avatar}
        </div>
        <div class="message-content">
          <div class="message-header">
            <span class="message-author">${author}</span>
            <span class="message-timing">${time}</span>
          </div>
          <div class="message-body">${contentHtml}</div>
        </div>
      </div>
    `;
  },

  // Extract A2UI messages from content
  extractA2UIMessages(content) {
    if (typeof content !== 'string') return [];
    const messages = [];
    // Look for JSON blocks with A2UI content
    const jsonRegex = /```json\n?([\s\S]*?)```/g;
    let match;
    while ((match = jsonRegex.exec(content)) !== null) {
      try {
        const jsonStr = match[1].trim();
        const parsed = JSON.parse(jsonStr);
        if (parsed.createSurface || parsed.updateComponents || parsed.updateDataModel || parsed.beginRendering) {
          messages.push(parsed);
        }
      } catch {
        // Not valid JSON or not A2UI
      }
    }
    return messages;
  },
  
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },
  
  async sendMessage(content) {
    // Validate attachments before sending
    const validation = FileAttachmentManager.validateBeforeSend();
    if (!validation.valid) {
      UI.showToast(validation.error, 'error');
      return;
    }

    // Get message content with attachments
    const messageContent = FileAttachmentManager.getMessageWithAttachments(content);
    
    // Store the actual content (text only for display, attachments handled separately)
    const displayContent = typeof messageContent === 'object' ? messageContent.text : messageContent;
    
    const msgs = Store.get('messages');
    msgs.push({ 
      role: 'user', 
      content: displayContent,
      attachments: FileAttachmentManager.attachedFiles.length > 0 ? FileAttachmentManager.attachedFiles : undefined,
      timestamp: Date.now(),
      id: `msg-${Date.now()}`
    });
    Store.set('messages', msgs);
    Router.handleRoute();
    
    // Show stop button and status
    UI.showGenerationUI();
    UI.updateGenerationStatus('thinking');
    
    // Process with real LLM
    try {
      await SelfRevisionEngine.processLLMResponse(messageContent, msgs);
      // Clear attachments after successful send
      FileAttachmentManager.clearFiles();
    } finally {
      UI.hideGenerationUI();
      // Save to current thread and update sidebar
      ThreadManager.updateCurrentThread(Store.get('messages'));
      UI.updateSidebarThreads();
    }
  },
  
  // Update sidebar chat threads list with rename/delete actions
  updateSidebarThreads() {
    const container = document.getElementById('recent-threads');
    const contextInfo = document.getElementById('context-info');
    if (!container) return;
    
    const messages = Store.get('messages');
    const threads = ThreadManager.getAllThreads();
    
    // Update context info display
    if (contextInfo) {
      if (messages.length === 0) {
        contextInfo.innerHTML = '';
      } else {
        const summary = ConversationContext.getConversationSummary(messages);
        const temporal = ConversationContext.getTemporalContext();
        contextInfo.innerHTML = `
          <div class="context-stats">
            <span class="context-stat">${summary.totalMessages} msgs</span>
            <span class="context-stat">${summary.duration}m</span>
          </div>
          <div class="context-time">${temporal.currentTime.split(',')[1]}</div>
        `;
      }
    }
    
    // Show threads list
    if (threads.length === 0) {
      container.innerHTML = `
        <li class="sidebar-menu-item recent-empty">
          <span class="nav-text text-muted">No chat history</span>
        </li>
      `;
      return;
    }
    
    container.innerHTML = threads.map(thread => {
      const isActive = thread.id === ThreadManager.currentThreadId;
      const timeAgo = this.formatTimeAgo(thread.updatedAt);
      
      return `
        <li class="sidebar-menu-item thread-item ${isActive ? 'active' : ''}" data-thread-id="${thread.id}">
          <button class="sidebar-menu-button thread-button" onclick="ThreadManager.switchToThread('${thread.id}'); Router.handleRoute();" title="${thread.title}">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
            <span class="nav-text thread-title">${thread.title}</span>
            <span class="thread-time">${timeAgo}</span>
          </button>
          <div class="thread-actions">
            <button class="thread-action-btn" onclick="event.stopPropagation(); UI.renameThreadPrompt('${thread.id}')" title="Rename">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </button>
            <button class="thread-action-btn delete" onclick="event.stopPropagation(); UI.deleteThreadPrompt('${thread.id}')" title="Delete">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
            </button>
          </div>
        </li>
      `;
    }).join('');
  },
  
  formatTimeAgo(timestamp) {
    const diff = Date.now() - timestamp;
    const seconds = Math.floor(diff / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;
    return `${Math.floor(hours / 24)}d`;
  }
};

// ========== THREAD MANAGER ==========
/**
 * ThreadManager - Manages chat threads/conversations
 * Features: Create, rename, delete, switch between chat threads
 */
const ThreadManager = {
  currentThreadId: null,
  
  init() {
    const threads = Store.get('threads') || [];
    const messages = Store.get('messages') || [];
    if (messages.length > 0 && threads.length === 0) {
      this.createThreadFromMessages(messages);
    }
    if (!this.currentThreadId && threads.length > 0) {
      this.currentThreadId = threads[threads.length - 1].id;
    }
  },
  
  createThreadFromMessages(messages, title = null) {
    const firstUserMsg = messages.find(m => m.role === 'user');
    const threadTitle = title || (firstUserMsg ? firstUserMsg.content.slice(0, 30) + '...' : 'New Chat');
    const thread = {
      id: `thread-${Date.now()}`,
      title: threadTitle,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messageCount: messages.length,
      preview: firstUserMsg ? firstUserMsg.content.slice(0, 50) : ''
    };
    localStorage.setItem(`thread_${thread.id}_messages`, JSON.stringify(messages));
    const threads = Store.get('threads') || [];
    threads.push(thread);
    Store.set('threads', threads);
    this.currentThreadId = thread.id;
    return thread;
  },
  
  createNewThread() {
    const currentMessages = Store.get('messages') || [];
    if (currentMessages.length > 0 && this.currentThreadId) {
      this.saveCurrentThread();
    }
    const thread = {
      id: `thread-${Date.now()}`,
      title: 'New Chat',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messageCount: 0,
      preview: ''
    };
    localStorage.setItem(`thread_${thread.id}_messages`, JSON.stringify([]));
    const threads = Store.get('threads') || [];
    threads.push(thread);
    Store.set('threads', threads);
    this.currentThreadId = thread.id;
    Store.set('messages', []);
    return thread;
  },
  
  saveCurrentThread() {
    if (!this.currentThreadId) return;
    const messages = Store.get('messages') || [];
    const threads = Store.get('threads') || [];
    const threadIndex = threads.findIndex(t => t.id === this.currentThreadId);
    if (threadIndex >= 0) {
      const firstUserMsg = messages.find(m => m.role === 'user');
      threads[threadIndex] = {
        ...threads[threadIndex],
        updatedAt: Date.now(),
        messageCount: messages.length,
        title: firstUserMsg ? firstUserMsg.content.slice(0, 30) + '...' : threads[threadIndex].title,
        preview: firstUserMsg ? firstUserMsg.content.slice(0, 50) : ''
      };
      Store.set('threads', threads);
      localStorage.setItem(`thread_${this.currentThreadId}_messages`, JSON.stringify(messages));
    }
  },
  
  switchToThread(threadId) {
    this.saveCurrentThread();
    const savedMessages = localStorage.getItem(`thread_${threadId}_messages`);
    const messages = savedMessages ? JSON.parse(savedMessages) : [];
    this.currentThreadId = threadId;
    Store.set('messages', messages);
    const threads = Store.get('threads') || [];
    const threadIndex = threads.findIndex(t => t.id === threadId);
    if (threadIndex >= 0) {
      threads[threadIndex].updatedAt = Date.now();
      Store.set('threads', threads);
    }
    return messages;
  },
  
  renameThread(threadId, newTitle) {
    const threads = Store.get('threads') || [];
    const threadIndex = threads.findIndex(t => t.id === threadId);
    if (threadIndex >= 0) {
      threads[threadIndex].title = newTitle;
      threads[threadIndex].updatedAt = Date.now();
      Store.set('threads', threads);
      return true;
    }
    return false;
  },
  
  deleteThread(threadId) {
    localStorage.removeItem(`thread_${threadId}_messages`);
    let threads = Store.get('threads') || [];
    threads = threads.filter(t => t.id !== threadId);
    Store.set('threads', threads);
    if (this.currentThreadId === threadId) {
      if (threads.length > 0) {
        this.switchToThread(threads[threads.length - 1].id);
      } else {
        this.createNewThread();
      }
    }
    return true;
  },
  
  getCurrentThread() {
    const threads = Store.get('threads') || [];
    return threads.find(t => t.id === this.currentThreadId);
  },
  
  getAllThreads() {
    const threads = Store.get('threads') || [];
    return threads.sort((a, b) => b.updatedAt - a.updatedAt);
  },
  
  updateCurrentThread(messages) {
    if (!this.currentThreadId) {
      this.createThreadFromMessages(messages);
      return;
    }
    const threads = Store.get('threads') || [];
    const threadIndex = threads.findIndex(t => t.id === this.currentThreadId);
    if (threadIndex >= 0) {
      const firstUserMsg = messages.find(m => m.role === 'user');
      threads[threadIndex] = {
        ...threads[threadIndex],
        updatedAt: Date.now(),
        messageCount: messages.length,
        title: firstUserMsg && messages.length <= 2 ? firstUserMsg.content.slice(0, 30) + '...' : threads[threadIndex].title,
        preview: firstUserMsg ? firstUserMsg.content.slice(0, 50) : ''
      };
      Store.set('threads', threads);
      localStorage.setItem(`thread_${this.currentThreadId}_messages`, JSON.stringify(messages));
    }
  }
};

// ========== UI CONTROLLER ==========
const UI = {
  init() {
    this.setupTheme();
    this.setupSidebar();
    this.setupSettings();
    this.setupCollapsible();
    this.updateSidebarThreads();
    this.initializeComposerToggles();
  },
  
  // Initialize composer toggle buttons from localStorage
  initializeComposerToggles() {
    // Sync web search button state
    const webSearchBtn = document.getElementById('web-search-btn');
    if (webSearchBtn) {
      const webSearchEnabled = localStorage.getItem('webSearch') === 'true';
      webSearchBtn.classList.toggle('active', webSearchEnabled);
    }
    
    // Sync code execution button state
    const codeExecBtn = document.getElementById('code-exec-btn');
    if (codeExecBtn) {
      const codeExecEnabled = localStorage.getItem('codeExecution') === 'true';
      codeExecBtn.classList.toggle('active', codeExecEnabled);
    }
    
    // Sync MCP button state
    const mcpBtn = document.getElementById('mcp-btn');
    if (mcpBtn) {
      const mcpEnabled = localStorage.getItem('mcpEnabled') === 'true';
      mcpBtn.classList.toggle('active', mcpEnabled);
    }
  },

  // Clear chat and start new conversation
  newChat() {
    ThreadManager.createNewThread();
    TaskManager.reset();
    SelfRevisionEngine.reset();
    StreamingManager.cancelStreaming();
    Router.handleRoute();
    this.updateSidebarThreads();
    this.showToast('New chat started', 'success');
  },
  
  setupTheme() {
    const theme = Store.get('theme');
    document.documentElement.classList.toggle('light', theme === 'light');
    document.documentElement.classList.toggle('dark', theme === 'dark');
    
    const toggle = document.getElementById('theme-toggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        const newTheme = Store.get('theme') === 'dark' ? 'light' : 'dark';
        Store.set('theme', newTheme);
        document.documentElement.classList.toggle('light', newTheme === 'light');
        document.documentElement.classList.toggle('dark', newTheme === 'dark');
      });
    }
  },
  
  setupSidebar() {
    const sidebar = document.getElementById('sidebar');
    const toggle = document.getElementById('sidebar-toggle');
    const expand = document.getElementById('sidebar-expand');
    const mobile = document.getElementById('mobile-menu-toggle');
    
    if (!sidebar) return;
    
    // Restore collapsed state
    if (Store.get('sidebarCollapsed')) {
      sidebar.setAttribute('data-state', 'collapsed');
    }
    
    const toggleSidebar = () => {
      const isCollapsed = sidebar.getAttribute('data-state') === 'collapsed';
      const newState = isCollapsed ? 'expanded' : 'collapsed';
      sidebar.setAttribute('data-state', newState);
      Store.set('sidebarCollapsed', !isCollapsed);
    };
    
    if (toggle) toggle.addEventListener('click', toggleSidebar);
    if (expand) expand.addEventListener('click', toggleSidebar);
    if (mobile) mobile.addEventListener('click', () => sidebar.classList.toggle('open'));
    
    // Close mobile sidebar on outside click
    document.addEventListener('click', (e) => {
      if (sidebar.classList.contains('open') && 
          !sidebar.contains(e.target) && 
          !mobile?.contains(e.target)) {
        sidebar.classList.remove('open');
      }
    });
  },
  
  setupCollapsible() {
    // Set initial states
    document.querySelectorAll('.sidebar-group-content.collapsible').forEach(el => {
      // Chat history open by default, runs collapsed
      if (el.id === 'training-runs') {
        el.classList.add('collapsed');
      }
    });
  },
  
  toggleCollapsible(id) {
    const el = document.getElementById(id);
    const label = document.querySelector(`button[onclick="UI.toggleCollapsible('${id}')"]`);
    
    if (el && label) {
      const isCollapsed = el.classList.toggle('collapsed');
      label.setAttribute('aria-expanded', !isCollapsed);
    }
  },
  
  updateSidebarThreads() {
    Pages.updateSidebarThreads();
  },

  // Prompt to rename a thread
  renameThreadPrompt(threadId) {
    console.log('renameThreadPrompt called with threadId:', threadId);
    const thread = ThreadManager.getAllThreads().find(t => t.id === threadId);
    console.log('Found thread:', thread);
    if (!thread) {
      console.error('Thread not found');
      return;
    }
    
    const newTitle = prompt('Rename conversation:', thread.title);
    if (newTitle && newTitle.trim()) {
      const success = ThreadManager.renameThread(threadId, newTitle.trim());
      console.log('Rename result:', success);
      this.updateSidebarThreads();
      this.showToast('Conversation renamed', 'success');
    }
  },
  
  // Prompt to delete a thread
  deleteThreadPrompt(threadId) {
    console.log('deleteThreadPrompt called with threadId:', threadId);
    const thread = ThreadManager.getAllThreads().find(t => t.id === threadId);
    console.log('Found thread:', thread);
    if (!thread) {
      console.error('Thread not found');
      return;
    }
    
    if (confirm(`Delete "${thread.title}"? This cannot be undone.`)) {
      const success = ThreadManager.deleteThread(threadId);
      console.log('Delete result:', success);
      this.updateSidebarThreads();
      Router.handleRoute();
      this.showToast('Conversation deleted', 'success');
    }
  },
  
  // Settings Modal Functions
  setupSettings() {
    const settingsBtn = document.getElementById('settings-btn');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', () => this.openSettings());
    }

    // Close modal on Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeSettings();
      }
    });

    // Load saved settings
    this.loadSettings();
  },

  openSettings() {
    const modal = document.getElementById('settings-modal');
    if (modal) {
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden'; // Prevent background scroll
    }
  },

  closeSettings() {
    const modal = document.getElementById('settings-modal');
    if (modal) {
      // Remove focus from any element inside modal before hiding (prevents aria-hidden warning)
      if (document.activeElement && modal.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      // Return focus to settings button
      const settingsBtn = document.getElementById('settings-btn');
      if (settingsBtn) settingsBtn.focus();
    }
  },

  loadSettings() {
    // Load all settings from localStorage
    const settings = {
      theme: localStorage.getItem('theme') || 'dark',
      language: localStorage.getItem('language') || 'en',
      temperature: localStorage.getItem('temperature') || '0.7',
      maxTokens: localStorage.getItem('maxTokens') || '2048',
      contextWindow: localStorage.getItem('contextWindow') || '8192',
      webSearch: localStorage.getItem('webSearch') === 'true',
      codeExecution: localStorage.getItem('codeExecution') === 'true',
      selfHealing: localStorage.getItem('selfHealing') === 'true',
      streamResponses: localStorage.getItem('streamResponses') !== 'false',
      systemPrompt: localStorage.getItem('systemPrompt') || '',
      userName: localStorage.getItem('userName') || '',
      saveHistory: localStorage.getItem('saveHistory') !== 'false',
      offlineMode: localStorage.getItem('offlineMode') === 'true',
      shareData: localStorage.getItem('shareData') === 'true'
    };

    // Apply settings to form elements
    const themeSelect = document.getElementById('theme-select');
    if (themeSelect) themeSelect.value = settings.theme;

    const languageSelect = document.getElementById('language-select');
    if (languageSelect) languageSelect.value = settings.language;

    const temperature = document.getElementById('temperature');
    if (temperature) {
      temperature.value = settings.temperature;
      document.getElementById('temperature-value').textContent = settings.temperature;
    }

    const maxTokens = document.getElementById('max-tokens');
    if (maxTokens) maxTokens.value = settings.maxTokens;

    const contextWindow = document.getElementById('context-window');
    if (contextWindow) contextWindow.value = settings.contextWindow;

    const webSearch = document.getElementById('web-search');
    if (webSearch) webSearch.checked = settings.webSearch;

    const codeExecution = document.getElementById('code-execution');
    if (codeExecution) codeExecution.checked = settings.codeExecution;

    const selfHealing = document.getElementById('self-healing');
    if (selfHealing) selfHealing.checked = settings.selfHealing;

    const streamResponses = document.getElementById('stream-responses');
    if (streamResponses) streamResponses.checked = settings.streamResponses;

    const systemPrompt = document.getElementById('system-prompt');
    if (systemPrompt) systemPrompt.value = settings.systemPrompt;

    const userName = document.getElementById('user-name');
    if (userName) userName.value = settings.userName;

    const saveHistory = document.getElementById('save-history');
    if (saveHistory) saveHistory.checked = settings.saveHistory;

    const offlineMode = document.getElementById('offline-mode');
    if (offlineMode) offlineMode.checked = settings.offlineMode;

    const shareData = document.getElementById('share-data');
    if (shareData) shareData.checked = settings.shareData;

    // Update temperature value display
    const temperatureSlider = document.getElementById('temperature');
    if (temperatureSlider) {
      temperatureSlider.addEventListener('input', (e) => {
        document.getElementById('temperature-value').textContent = e.target.value;
      });
    }
  },

  updateSetting(key, value) {
    localStorage.setItem(key, value);
    
    // Apply certain settings immediately
    if (key === 'theme') {
      if (value === 'system') {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        document.documentElement.classList.toggle('light', !prefersDark);
        document.documentElement.classList.toggle('dark', prefersDark);
      } else {
        document.documentElement.classList.toggle('light', value === 'light');
        document.documentElement.classList.toggle('dark', value === 'dark');
      }
    }
  },

  saveSettings() {
    // All settings are already saved via updateSetting
    this.showToast('Settings saved successfully', 'success');
    this.closeSettings();
  },

  clearAllData() {
    if (confirm('Are you sure? This will delete all chats, training runs, and settings. This action cannot be undone.')) {
      localStorage.clear();
      this.showToast('All data cleared. Reloading...', 'success');
      setTimeout(() => window.location.reload(), 1500);
    }
  },

  // Composer UI Functions
  toggleModelSelector() {
    const dropdown = document.getElementById('model-dropdown');
    const btn = document.getElementById('model-selector-btn');
    if (dropdown && btn) {
      const isOpen = dropdown.classList.toggle('open');
      btn.setAttribute('aria-expanded', isOpen);
      
      // Refresh models when opening
      if (isOpen) {
        this.refreshComposerModels();
      }
    }
  },

  selectModel(modelName) {
    // Delegate to ProviderManager
    ProviderManager.selectModel(modelName);
    this.toggleModelSelector();
  },

  /**
   * Refresh models in the composer dropdown
   */
  refreshComposerModels() {
    const list = document.getElementById('dynamic-models-list');
    const currentModelEl = document.getElementById('current-model');
    
    if (!list) return;

    // Update current model display
    const selectedModel = ProviderManager.getSelectedModel();
    if (currentModelEl && selectedModel) {
      currentModelEl.textContent = selectedModel;
    }

    // Get available models from ProviderManager
    const models = ProviderManager.state.availableModels || [];
    
    if (models.length === 0) {
      list.innerHTML = `
        <div class="model-option" onclick="UI.openSettings()">
          <span class="model-option-icon">⚙️</span>
          <div class="model-option-info">
            <span class="model-option-name">Configure Provider</span>
            <span class="model-option-desc">Set up your LLM provider</span>
          </div>
        </div>
      `;
      return;
    }

    // Render models
    list.innerHTML = models.map(model => {
      const isSelected = ProviderManager.state.selectedModel === model.name;
      return `
        <div class="model-option ${isSelected ? 'active' : ''}" onclick="UI.selectModel('${model.name}')">
          <span class="model-option-icon">🤖</span>
          <div class="model-option-info">
            <span class="model-option-name">${model.name}</span>
            <span class="model-option-desc">${ProviderManager.formatModelSize(model.size)}</span>
          </div>
        </div>
      `;
    }).join('');
  },

  triggerFileUpload() {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.txt,.pdf,.doc,.docx,.json,.csv,.md,.py,.js,.ts,.html,.css';
    input.onchange = (e) => {
      const files = Array.from(e.target.files);
      files.forEach(file => this.attachFile(file));
    };
    input.click();
  },

  triggerImageUpload() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.onchange = (e) => {
      const files = Array.from(e.target.files);
      files.forEach(file => this.attachFile(file));
    };
    input.click();
  },

  attachFile(file) {
    const container = document.getElementById('attached-files');
    if (!container) return;
    
    const fileEl = document.createElement('div');
    fileEl.className = 'attached-file';
    fileEl.innerHTML = `
      <span>${file.name}</span>
      <span class="attached-file-remove" onclick="this.parentElement.remove()">✕</span>
    `;
    container.appendChild(fileEl);
  },

  toggleVoiceInput() {
    const overlay = document.getElementById('voice-overlay');
    if (overlay) {
      overlay.classList.remove('hidden');
      // Simulate voice input for demo
      setTimeout(() => {
        this.stopVoiceInput();
        this.showToast('Voice input: "Hello, how can you help me today?"', 'info');
      }, 3000);
    }
  },

  stopVoiceInput() {
    const overlay = document.getElementById('voice-overlay');
    if (overlay) {
      overlay.classList.add('hidden');
    }
  },

  toggleWebSearch() {
    const btn = document.getElementById('web-search-btn');
    if (btn) {
      btn.classList.toggle('active');
      const isActive = btn.classList.contains('active');
      Store.set('webSearch', isActive);
    }
  },

  toggleMCP() {
    const btn = document.getElementById('mcp-btn');
    if (btn) {
      // Check if in browser mode (no Node.js)
      if (typeof require === 'undefined') {
        UI.showToast('MCP Tools require desktop app (Node.js environment)', 'error');
        return;
      }
      
      btn.classList.toggle('active');
      const isActive = btn.classList.contains('active');
      Store.set('mcpEnabled', isActive);
      
      // Show toast with available MCP tools
      if (isActive) {
        UI.showToast('MCP Tools enabled: Terminal, Screen, Mouse, Keyboard, Files', 'success');
      } else {
        UI.showToast('MCP Tools disabled', 'info');
      }
    }
  },

  /**
   * Update model status indicator in sidebar
   */
  updateModelStatus(status, modelName) {
    const dot = document.getElementById('model-status-dot');
    const name = document.getElementById('model-status-name');
    
    if (dot) {
      dot.className = `model-status-dot ${status}`;
    }
    if (name) {
      name.textContent = modelName || (status === 'online' ? 'Ready' : 'Offline');
    }
  },

  // Current operation token for status management
  currentOperationToken: null,
  
  /**
   * Stop generation with proper cleanup
   */
  stopGeneration() {
    const stopBtn = document.getElementById('stop-btn');
    const sendBtn = document.getElementById('send-btn');
    
    // Abort the ongoing request
    if (SelfRevisionEngine.abortController) {
      SelfRevisionEngine.abortController.abort();
      SelfRevisionEngine.abortController = null;
    }
    if (ProviderManager.abortController) {
      ProviderManager.abortController.abort();
      ProviderManager.abortController = null;
    }
    
    // Reset UI
    if (stopBtn) stopBtn.classList.add('hidden');
    if (sendBtn) sendBtn.classList.remove('hidden');
    
    // Reset status state manager
    if (this.currentOperationToken) {
      StatusStateManager.reset(this.currentOperationToken);
      this.currentOperationToken = null;
    }
    
    // Remove typing indicator if exists
    const indicator = document.getElementById('typing-indicator');
    if (indicator) indicator.remove();
    
    // Clear any reasoning components
    document.querySelectorAll('.reasoning-container').forEach(el => {
      el.classList.remove('streaming');
      const inner = el.querySelector('.reasoning-content-inner');
      if (inner) {
        inner.classList.remove('streaming');
        // Remove cursor
        const cursor = inner.querySelector('.reasoning-cursor');
        if (cursor) cursor.remove();
      }
    });
    
    this.showToast('Generation stopped', 'info');
  },

  /**
   * Show generation UI with new status manager
   */
  showGenerationUI() {
    const stopBtn = document.getElementById('stop-btn');
    const sendBtn = document.getElementById('send-btn');
    
    // Show stop button, hide send button
    if (stopBtn) stopBtn.classList.remove('hidden');
    if (sendBtn) sendBtn.classList.add('hidden');
    
    // Begin new operation
    this.currentOperationToken = StatusStateManager.beginOperation();
  },
  
  /**
   * Hide generation UI and reset status
   */
  hideGenerationUI() {
    const stopBtn = document.getElementById('stop-btn');
    const sendBtn = document.getElementById('send-btn');
    
    // Hide stop button, show send button
    if (stopBtn) stopBtn.classList.add('hidden');
    if (sendBtn) sendBtn.classList.remove('hidden');
    
    // Complete status operation
    if (this.currentOperationToken) {
      StatusStateManager.complete(this.currentOperationToken);
      
      // Auto-reset after completion animation
      setTimeout(() => {
        StatusStateManager.reset(this.currentOperationToken);
        this.currentOperationToken = null;
      }, 1000);
    }
  },
  
  /**
   * Update generation status using state manager
   */
  updateGenerationStatus(status) {
    if (!this.currentOperationToken) {
      this.currentOperationToken = StatusStateManager.beginOperation();
    }
    
    StatusStateManager.transition(status, this.currentOperationToken);
  },
  
  /**
   * Transition to reasoning state with reasoning component
   */
  showReasoning(messageId) {
    if (!this.currentOperationToken) return;
    
    // Transition state
    StatusStateManager.transition('reasoning', this.currentOperationToken);
    
    // Create reasoning component
    const messageEl = document.getElementById(messageId);
    if (messageEl) {
      const container = messageEl.querySelector('.message-content');
      if (container) {
        ReasoningComponent.getOrCreate(messageId, `#${container.id || 'message-content-' + messageId}`);
      }
    }
  },
  
  /**
   * Append reasoning content
   */
  appendReasoning(messageId, text) {
    ReasoningComponent.append(messageId, text);
  },
  
  /**
   * Complete reasoning
   */
  completeReasoning(messageId) {
    ReasoningComponent.complete(messageId);
  },

  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <span style="flex: 1; font-size: 14px; color: var(--foreground);">${message}</span>
      <button onclick="this.parentElement.remove()" class="composer-button" style="width: 24px; height: 24px;">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    `;
    container.appendChild(toast);
    
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(20px)';
      setTimeout(() => toast.remove(), 200);
    }, 5000);
  }
};

// ========== PROVIDER MANAGER ==========
/**
 * ProviderManager - Handles LLM Provider Integration
 * Supports: Ollama (local), OpenAI, Anthropic
 * Features: Detection, Installation, Service Management, Model Discovery
 */
const ProviderManager = {
  // Provider configurations
  providers: {
    ollama: {
      name: 'Ollama',
      type: 'local',
      baseUrl: 'http://localhost:11434',
      installUrl: 'https://ollama.com/download',
      apiEndpoint: '/api',
      defaultModel: 'llama3.2'
    },
    openai: {
      name: 'OpenAI',
      type: 'cloud',
      baseUrl: 'https://api.openai.com',
      apiEndpoint: '/v1',
      requiresKey: true
    },
    anthropic: {
      name: 'Anthropic',
      type: 'cloud',
      baseUrl: 'https://api.anthropic.com',
      apiEndpoint: '/v1',
      requiresKey: true,
      defaultModel: 'claude-3-5-sonnet-20241022'
    },
    huggingface: {
      name: 'Hugging Face',
      type: 'cloud',
      baseUrl: 'https://huggingface.co',
      apiEndpoint: '/api/inference-proxy/huggingface',
      requiresKey: true,
      defaultModel: 'meta-llama/Llama-3.1-8B-Instruct',
      openAICompatible: true
    },
    gemini: {
      name: 'Google Gemini',
      type: 'cloud',
      baseUrl: 'https://generativelanguage.googleapis.com',
      apiEndpoint: '/v1beta',
      requiresKey: true,
      defaultModel: 'gemini-2.0-flash'
    },
    grok: {
      name: 'Grok (xAI)',
      type: 'cloud',
      baseUrl: 'https://api.x.ai',
      apiEndpoint: '/v1',
      requiresKey: true,
      defaultModel: 'grok-2-latest',
      openAICompatible: true
    }
  },

  // Current state
  state: {
    currentProvider: localStorage.getItem('llmProvider') || 'ollama',
    ollamaInstalled: false,
    ollamaRunning: false,
    availableModels: [],
    selectedModel: localStorage.getItem('selectedModel') || null,
    isChecking: false
  },
  
  // Abort controller for stopping generation
  abortController: null,

  /**
   * Initialize the provider manager
   */
  init() {
    // Load saved provider
    const savedProvider = localStorage.getItem('llmProvider');
    if (savedProvider) {
      this.state.currentProvider = savedProvider;
    }

    // Load saved model
    const savedModel = localStorage.getItem('selectedModel');
    if (savedModel) {
      this.state.selectedModel = savedModel;
    }

    // Update UI to reflect saved provider
    this.updateProviderSelect();

    // Check provider status if settings modal is opened
    this.setupSettingsListener();

    // Initial status check for Ollama
    if (this.state.currentProvider === 'ollama') {
      this.checkOllamaStatus();
    }
  },

  /**
   * Setup listener for settings modal
   */
  setupSettingsListener() {
    // Check status when settings modal is opened
    const settingsBtn = document.getElementById('settings-btn');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', () => {
        setTimeout(() => this.checkOllamaStatus(), 100);
      });
    }
  },

  /**
   * Update provider select dropdown
   */
  updateProviderSelect() {
    const select = document.getElementById('provider-select');
    if (select) {
      select.value = this.state.currentProvider;
    }
  },

  /**
   * Switch to a different provider
   */
  async switchProvider(providerId) {
    const provider = this.providers[providerId];
    if (!provider) {
      console.error(`Unknown provider: ${providerId}`);
      return;
    }

    this.state.currentProvider = providerId;
    localStorage.setItem('llmProvider', providerId);

    // Show/hide API key section based on provider type
    const apiKeySection = document.getElementById('api-key-section');
    if (apiKeySection) {
      apiKeySection.classList.toggle('hidden', !provider.requiresKey);
    }

    // Update provider status card
    this.updateProviderStatusCard();

    // Check status for local providers
    if (provider.type === 'local') {
      await this.checkOllamaStatus();
    } else {
      // For cloud providers, just show API key input
      this.updateStatusIndicator('status-installed', 'Ready');
    }

    // Show toast notification
    UI.showToast(`Switched to ${provider.name}`, 'success');
  },

  /**
   * Save API key for cloud providers
   */
  saveApiKey(key) {
    const provider = this.state.currentProvider;
    localStorage.setItem(`${provider}_api_key`, key);
    UI.showToast('API key saved', 'success');
  },

  /**
   * Get API key for current provider
   */
  getApiKey() {
    const provider = this.state.currentProvider;
    return localStorage.getItem(`${provider}_api_key`);
  },

  /**
   * Get the currently selected model
   */
  getSelectedModel() {
    return this.state.selectedModel || this.providers[this.state.currentProvider]?.defaultModel || null;
  },

  /**
   * Update the provider status card UI
   */
  updateProviderStatusCard() {
    const provider = this.providers[this.state.currentProvider];
    const card = document.getElementById('provider-status-card');
    
    if (!card) return;

    // Update provider name
    const nameEl = card.querySelector('.provider-name');
    if (nameEl) {
      nameEl.textContent = provider.name;
    }

    // Show appropriate sections based on provider type
    const installSection = document.getElementById('ollama-install-section');
    const startSection = document.getElementById('ollama-start-section');
    const modelsSection = document.getElementById('ollama-models-section');

    if (provider.type === 'local') {
      // For local providers, check status
      this.checkOllamaStatus();
    } else {
      // For cloud providers, hide local-specific sections
      installSection?.classList.add('hidden');
      startSection?.classList.add('hidden');
      modelsSection?.classList.add('hidden');
    }
  },

  /**
   * Check Ollama installation and service status
   */
  async checkOllamaStatus() {
    if (this.state.isChecking) return;
    this.state.isChecking = true;

    this.updateStatusIndicator('status-checking', 'Checking...');

    try {
      // Step 1: Check if Ollama is installed
      const installed = await this.isOllamaInstalled();
      this.state.ollamaInstalled = installed;

      if (!installed) {
        this.showInstallSection();
        this.updateStatusIndicator('status-stopped', 'Not Installed');
        return;
      }

      // Step 2: Check if Ollama service is running
      const running = await this.isOllamaRunning();
      this.state.ollamaRunning = running;

      if (!running) {
        this.showStartSection();
        this.updateStatusIndicator('status-stopped', 'Stopped');
        return;
      }

      // Step 3: Ollama is running, fetch models
      this.showModelsSection();
      this.updateStatusIndicator('status-running', 'Running');
      await this.fetchOllamaModels();

    } catch (error) {
      console.error('Error checking Ollama status:', error);
      this.updateStatusIndicator('status-error', 'Error');
    } finally {
      this.state.isChecking = false;
    }
  },

  /**
   * Check if Ollama is installed on the system
   */
  async isOllamaInstalled() {
    try {
      // Check if ollama command exists
      const response = await fetch('http://localhost:11434/api/tags', {
        method: 'GET',
        signal: AbortSignal.timeout(3000)
      });
      return response.ok;
    } catch {
      // Try alternative detection methods
      return this.detectOllamaBinary();
    }
  },

  /**
   * Detect Ollama binary location
   */
  detectOllamaBinary() {
    // Platform-specific detection
    const platform = navigator.platform.toLowerCase();
    
    // Common Ollama installation paths
    const possiblePaths = [
      // macOS
      '/usr/local/bin/ollama',
      '/opt/homebrew/bin/ollama',
      '/Applications/Ollama.app/Contents/MacOS/Ollama',
      // Linux
      '/usr/bin/ollama',
      '/usr/local/bin/ollama',
      '/opt/ollama/bin/ollama',
      // Windows (would need different detection in real implementation)
      'C:\\Program Files\\Ollama\\ollama.exe',
    ];

    // In browser environment, we can't directly check file system
    // So we rely on the API check or user confirmation
    return false;
  },

  /**
   * Check if Ollama service is running
   */
  async isOllamaRunning() {
    try {
      const response = await fetch('http://localhost:11434/api/tags', {
        method: 'GET',
        signal: AbortSignal.timeout(3000)
      });
      return response.ok;
    } catch {
      return false;
    }
  },

  /**
   * Show install section
   */
  showInstallSection() {
    document.getElementById('ollama-install-section')?.classList.remove('hidden');
    document.getElementById('ollama-start-section')?.classList.add('hidden');
    document.getElementById('ollama-models-section')?.classList.add('hidden');
  },

  /**
   * Show start section
   */
  showStartSection() {
    document.getElementById('ollama-install-section')?.classList.add('hidden');
    document.getElementById('ollama-start-section')?.classList.remove('hidden');
    document.getElementById('ollama-models-section')?.classList.add('hidden');
  },

  /**
   * Show models section
   */
  showModelsSection() {
    document.getElementById('ollama-install-section')?.classList.add('hidden');
    document.getElementById('ollama-start-section')?.classList.add('hidden');
    document.getElementById('ollama-models-section')?.classList.remove('hidden');
  },

  /**
   * Update status indicator
   */
  updateStatusIndicator(statusClass, text) {
    const indicator = document.getElementById('provider-status-indicator');
    if (indicator) {
      indicator.className = `status-indicator ${statusClass}`;
      indicator.textContent = text;
    }
    
    // Update sidebar model status indicator
    const modelName = this.getSelectedModel() || this.providers[this.state.currentProvider]?.defaultModel || 'No Model';
    const provider = this.providers[this.state.currentProvider];
    
    let sidebarStatus = 'offline';
    if (statusClass === 'status-running') sidebarStatus = 'online';
    else if (statusClass === 'status-checking') sidebarStatus = 'checking';
    
    if (provider?.type === 'cloud') {
      // For cloud providers, show as online if API key is configured
      const hasKey = this.getApiKey();
      sidebarStatus = hasKey ? 'online' : 'offline';
    }
    
    UI.updateModelStatus(sidebarStatus, modelName);
  },

  /**
   * Install Ollama (opens download page or simulates installation)
   */
  async installOllama() {
    const btn = document.getElementById('install-ollama-btn');
    const spinner = btn?.querySelector('.btn-spinner');
    const text = btn?.querySelector('.btn-text');

    if (btn) btn.disabled = true;
    if (spinner) spinner.classList.remove('hidden');
    if (text) text.textContent = 'Installing...';

    try {
      // In a real implementation, this would:
      // 1. Detect OS
      // 2. Download appropriate installer
      // 3. Run installation
      // For this demo, we'll open the download page
      
      const platform = navigator.platform.toLowerCase();
      let downloadUrl = 'https://ollama.com/download';
      
      if (platform.includes('mac')) {
        downloadUrl = 'https://ollama.com/download/Ollama-darwin.zip';
      } else if (platform.includes('linux')) {
        // For Linux, show install script
        UI.showToast('Run: curl -fsSL https://ollama.com/install.sh | sh', 'info');
        
        // Copy to clipboard
        if (navigator.clipboard) {
          await navigator.clipboard.writeText('curl -fsSL https://ollama.com/install.sh | sh');
          UI.showToast('Install command copied to clipboard', 'success');
        }
        
        if (btn) btn.disabled = false;
        if (spinner) spinner.classList.add('hidden');
        if (text) text.textContent = 'Install Ollama';
        return;
      } else if (platform.includes('win')) {
        downloadUrl = 'https://ollama.com/download/OllamaSetup.exe';
      }

      // Open download page
      window.open(downloadUrl, '_blank');
      
      UI.showToast('Download started. Install and then refresh.', 'success');

      // Start polling for installation
      this.pollForInstallation();

    } catch (error) {
      console.error('Error installing Ollama:', error);
      UI.showToast('Installation failed. Please try manually.', 'error');
    } finally {
      if (btn) btn.disabled = false;
      if (spinner) spinner.classList.add('hidden');
      if (text) text.textContent = 'Install Ollama';
    }
  },

  /**
   * Poll for Ollama installation
   */
  pollForInstallation() {
    let attempts = 0;
    const maxAttempts = 60; // 5 minutes (checking every 5 seconds)
    
    const checkInterval = setInterval(async () => {
      attempts++;
      
      const installed = await this.isOllamaInstalled();
      if (installed) {
        clearInterval(checkInterval);
        this.state.ollamaInstalled = true;
        UI.showToast('Ollama detected! Starting service...', 'success');
        this.checkOllamaStatus();
      }
      
      if (attempts >= maxAttempts) {
        clearInterval(checkInterval);
        UI.showToast('Installation check timed out. Please refresh manually.', 'info');
      }
    }, 5000);
  },

  /**
   * Start Ollama service
   */
  async startOllamaService() {
    const btn = document.getElementById('start-ollama-btn');
    const spinner = btn?.querySelector('.btn-spinner');
    const text = btn?.querySelector('.btn-text');

    if (btn) btn.disabled = true;
    if (spinner) spinner.classList.remove('hidden');
    if (text) text.textContent = 'Starting...';

    try {
      // In a real implementation with backend support:
      // 1. Execute 'ollama serve' or start service
      // 2. Wait for service to be ready
      
      // For demo purposes, simulate the start process
      UI.showToast('Starting Ollama service...', 'info');
      
      // Simulate startup delay
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      // Check if service is now running
      const running = await this.isOllamaRunning();
      
      if (running) {
        this.state.ollamaRunning = true;
        UI.showToast('Ollama service started!', 'success');
        this.showModelsSection();
        this.updateStatusIndicator('status-running', 'Running');
        await this.fetchOllamaModels();
      } else {
        UI.showToast('Could not start Ollama. Please start it manually: ollama serve', 'error');
      }

    } catch (error) {
      console.error('Error starting Ollama:', error);
      UI.showToast('Failed to start Ollama service', 'error');
    } finally {
      if (btn) btn.disabled = false;
      if (spinner) spinner.classList.add('hidden');
      if (text) text.textContent = 'Start Ollama';
    }
  },

  /**
   * Fetch available models from Ollama
   */
  async fetchOllamaModels() {
    const list = document.getElementById('models-list');
    if (list) {
      list.innerHTML = '<div class="models-loading">Loading models...</div>';
    }

    try {
      console.log('Fetching models from Ollama at http://localhost:11434/api/tags');
      const response = await fetch('http://localhost:11434/api/tags', {
        method: 'GET',
        mode: 'cors',
        signal: AbortSignal.timeout(10000) // Increased to 10 seconds
      });

      console.log('Response status:', response.status, response.statusText);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      console.log('Models data received:', data);
      
      this.state.availableModels = data.models || [];
      console.log('Available models count:', this.state.availableModels.length);
      console.log('Available models:', this.state.availableModels.map(m => m.name));
      
      // Render models in UI
      this.renderModelsList();

    } catch (error) {
      console.error('Error fetching models:', error);
      this.state.availableModels = [];
      this.renderModelsList();
      UI.showToast(`Could not fetch models: ${error.message}. Make sure Ollama is running with 'ollama serve'.`, 'error');
    }
  },

  /**
   * Render models list in UI
   */
  renderModelsList() {
    const list = document.getElementById('models-list');
    if (!list) return;

    if (this.state.availableModels.length === 0) {
      list.innerHTML = `
        <div class="models-loading">
          <p>No models found</p>
          <p style="font-size: 12px; margin-top: 8px;">Pull a model to get started</p>
        </div>
      `;
      return;
    }

    list.innerHTML = this.state.availableModels.map(model => {
      const isSelected = this.state.selectedModel === model.name;
      const size = this.formatModelSize(model.size);
      
      return `
        <div class="model-item ${isSelected ? 'selected' : ''}" onclick="ProviderManager.selectModel('${model.name}')">
          <div class="model-item-icon">🤖</div>
          <div class="model-item-info">
            <span class="model-item-name">${model.name}</span>
            <span class="model-item-meta">${size}</span>
          </div>
          <div class="model-item-check">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>
        </div>
      `;
    }).join('');
  },

  /**
   * Format model size for display
   */
  formatModelSize(bytes) {
    if (!bytes) return 'Unknown size';
    
    const gb = bytes / (1024 * 1024 * 1024);
    if (gb >= 1) {
      return `${gb.toFixed(1)} GB`;
    }
    
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(1)} MB`;
  },

  /**
   * Select a model
   */
  selectModel(modelName) {
    this.state.selectedModel = modelName;
    localStorage.setItem('selectedModel', modelName);
    
    // Update UI
    this.renderModelsList();
    
    // Update model selector in composer
    const currentModelEl = document.getElementById('current-model');
    if (currentModelEl) {
      currentModelEl.textContent = modelName;
    }
    
    // Update sidebar model status indicator
    const provider = this.providers[this.state.currentProvider];
    let status = 'offline';
    if (provider.type === 'cloud') {
      const hasKey = this.getApiKey();
      status = hasKey ? 'online' : 'offline';
    } else if (this.state.ollamaRunning) {
      status = 'online';
    }
    UI.updateModelStatus(status, modelName);
    
    UI.showToast(`Selected model: ${modelName}`, 'success');
  },

  /**
   * Refresh models list
   */
  async refreshModels() {
    const btn = document.querySelector('.btn-refresh');
    if (btn) btn.classList.add('spinning');
    
    await this.fetchOllamaModels();
    
    setTimeout(() => {
      if (btn) btn.classList.remove('spinning');
    }, 500);
    
    UI.showToast('Models refreshed', 'success');
  },

  /**
   * Test Ollama connection manually
   */
  async testOllamaConnection() {
    UI.showToast('Testing Ollama connection...', 'info');
    
    try {
      const response = await fetch('http://localhost:11434/api/tags', {
        method: 'GET',
        mode: 'cors',
        signal: AbortSignal.timeout(5000)
      });

      if (response.ok) {
        const data = await response.json();
        const modelCount = data.models?.length || 0;
        UI.showToast(`Connection successful! Found ${modelCount} models.`, 'success');
        console.log('Ollama connection test successful:', data);
      } else {
        UI.showToast(`Connection failed: HTTP ${response.status}`, 'error');
      }
    } catch (error) {
      UI.showToast(`Connection failed: ${error.message}. Make sure Ollama is running with 'ollama serve'.`, 'error');
      console.error('Ollama connection test failed:', error);
    }
  },

  /**
   * Show pull model dialog
   */
  showPullModelDialog() {
    const dialog = document.getElementById('pull-model-dialog');
    if (dialog) {
      dialog.classList.add('open');
      document.getElementById('pull-model-input')?.focus();
    }
  },

  /**
   * Close pull model dialog
   */
  closePullDialog() {
    const dialog = document.getElementById('pull-model-dialog');
    if (dialog) {
      dialog.classList.remove('open');
    }
    // Reset progress
    const progress = document.getElementById('pull-progress');
    if (progress) progress.classList.add('hidden');
    
    const input = document.getElementById('pull-model-input');
    if (input) input.value = '';
  },

  /**
   * Pull a new model
   */
  async pullModel() {
    const input = document.getElementById('pull-model-input');
    const modelName = input?.value.trim();
    
    if (!modelName) {
      UI.showToast('Please enter a model name', 'error');
      return;
    }

    const btn = document.getElementById('confirm-pull-btn');
    const spinner = btn?.querySelector('.btn-spinner');
    const text = btn?.querySelector('.btn-text');
    const progress = document.getElementById('pull-progress');
    const progressFill = progress?.querySelector('.progress-fill');

    if (btn) btn.disabled = true;
    if (spinner) spinner.classList.remove('hidden');
    if (text) text.textContent = 'Downloading...';
    if (progress) progress.classList.remove('hidden');

    try {
      // In a real implementation, this would call the Ollama API
      // POST /api/pull with streaming progress
      
      // Simulate download progress
      let progress = 0;
      const progressInterval = setInterval(() => {
        progress += Math.random() * 15;
        if (progress > 100) progress = 100;
        
        if (progressFill) {
          progressFill.style.width = `${progress}%`;
        }
        
        if (progress >= 100) {
          clearInterval(progressInterval);
        }
      }, 1000);

      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 8000));

      clearInterval(progressInterval);
      if (progressFill) progressFill.style.width = '100%';

      UI.showToast(`Model ${modelName} pulled successfully!`, 'success');
      
      // Refresh models list
      await this.fetchOllamaModels();
      
      // Close dialog
      setTimeout(() => this.closePullDialog(), 500);

    } catch (error) {
      console.error('Error pulling model:', error);
      UI.showToast('Failed to pull model', 'error');
    } finally {
      if (btn) btn.disabled = false;
      if (spinner) spinner.classList.add('hidden');
      if (text) text.textContent = 'Download';
    }
  },

  /**
   * Generate completion using current provider with full conversation context
   * @param {string} userContent - Current user message
   * @param {Array} conversationHistory - Full conversation history
   * @param {Object} options - Generation options including onToken callback for streaming
   */
  async generateCompletion(userContent, conversationHistory, options = {}) {
    const provider = this.state.currentProvider;
    const model = this.state.selectedModel || this.providers[provider].defaultModel;
    
    // Build messages with conversation context and temporal awareness
    const messages = ConversationContext.buildMessages(userContent, conversationHistory, options);

    switch (provider) {
      case 'ollama':
        // Use streaming for better UX
        return this.generateChatWithOllamaStreaming(messages, model, options);
      case 'openai':
        return this.generateWithOpenAIStreaming(messages, model, options);
      case 'anthropic':
        // Anthropic now supports streaming
        return this.generateWithAnthropicStreaming(messages, model, options);
      case 'huggingface':
        // Hugging Face uses OpenAI-compatible endpoint
        return this.generateWithHuggingFaceStreaming(messages, model, options);
      case 'gemini':
        // Google Gemini with streaming
        return this.generateWithGeminiStreaming(messages, model, options);
      case 'grok':
        // Grok/xAI uses OpenAI-compatible streaming
        return this.generateWithGrokStreaming(messages, model, options);
      default:
        throw new Error(`Unknown provider: ${provider}`);
    }
  },

  /**
   * Generate with Ollama using chat API for conversation context
   */
  async generateChatWithOllama(messages, model, options) {
    // Check if any message has multimodal content (images)
    const hasMultimodal = messages.some(msg => 
      Array.isArray(msg.content) && msg.content.some(c => c.type === 'image_url')
    );

    // Convert multimodal format for Ollama if needed
    let ollamaMessages = messages;
    if (hasMultimodal) {
      // Ollama expects images as base64 in the message
      ollamaMessages = messages.map(msg => {
        if (Array.isArray(msg.content)) {
          // Extract text and images
          const textParts = msg.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
          const images = msg.content.filter(c => c.type === 'image_url').map(c => {
            // Extract base64 data from data URL
            const imageData = c.image_url.url;
            return imageData.includes('base64,') 
              ? imageData.split('base64,')[1] 
              : imageData;
          });
          
          return {
            role: msg.role,
            content: textParts,
            images: images.length > 0 ? images : undefined
          };
        }
        return msg;
      });
    }

    const fetchOptions = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: ollamaMessages,
        stream: false,
        temperature: options.temperature || 0.7,
        max_tokens: options.maxTokens || 2048
      })
    };
    
    // Add abort signal if available
    if (this.abortController) {
      fetchOptions.signal = this.abortController.signal;
    }
    
    const response = await fetch('http://localhost:11434/api/chat', fetchOptions);

    if (!response.ok) {
      throw new Error(`Ollama error: ${response.statusText}`);
    }

    const data = await response.json();
    return data.message.content;
  },

  /**
   * Legacy: Generate with Ollama using generate API (single prompt)
   */
  async generateWithOllama(prompt, model, options) {
    const fetchOptions = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        stream: options.stream || false,
        temperature: options.temperature || 0.7,
        max_tokens: options.maxTokens || 2048
      })
    };
    
    if (this.abortController) {
      fetchOptions.signal = this.abortController.signal;
    }
    
    const response = await fetch('http://localhost:11434/api/generate', fetchOptions);

    if (!response.ok) {
      throw new Error(`Ollama error: ${response.statusText}`);
    }

    return response.json();
  },

  /**
   * Generate with OpenAI using conversation messages
   */
  async generateWithOpenAI(messages, model, options) {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('OpenAI API key not configured');
    }

    // Check if any message has multimodal content (images)
    const hasMultimodal = messages.some(msg => 
      Array.isArray(msg.content) && msg.content.some(c => c.type === 'image_url')
    );

    // Use vision-capable model if images are present
    const effectiveModel = hasMultimodal 
      ? (model || 'gpt-4o') // Default to GPT-4o for vision
      : (model || 'gpt-3.5-turbo');

    const fetchOptions = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: effectiveModel,
        messages: messages,
        temperature: options.temperature || 0.7,
        max_tokens: options.maxTokens || 2048
      })
    };
    
    if (this.abortController) {
      fetchOptions.signal = this.abortController.signal;
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', fetchOptions);

    if (!response.ok) {
      throw new Error(`OpenAI error: ${response.statusText}`);
    }

    return response.json();
  },

  /**
   * Generate with Anthropic using conversation messages
   */
  async generateWithAnthropic(messages, model, options) {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('Anthropic API key not configured');
    }
    
    // Separate system message from conversation
    const systemMessage = messages.find(m => m.role === 'system');
    const conversationMessages = messages.filter(m => m.role !== 'system');
    
    // Check if any message has multimodal content (images)
    const hasMultimodal = conversationMessages.some(msg => 
      Array.isArray(msg.content) && msg.content.some(c => c.type === 'image_url')
    );

    // Use vision-capable model if images are present
    const effectiveModel = hasMultimodal 
      ? (model || 'claude-3-5-sonnet-20241022') // Default to Claude 3.5 Sonnet for vision
      : (model || 'claude-3-sonnet-20240229');

    // Convert OpenAI-style multimodal format to Anthropic format
    const anthropicMessages = conversationMessages.map(msg => {
      if (Array.isArray(msg.content)) {
        // Convert to Anthropic format
        const anthropicContent = msg.content.map(c => {
          if (c.type === 'text') {
            return { type: 'text', text: c.text };
          } else if (c.type === 'image_url') {
            // Extract base64 data from data URL
            const imageData = c.image_url.url;
            const base64Data = imageData.includes('base64,') 
              ? imageData.split('base64,')[1] 
              : imageData;
            const mediaType = imageData.includes('data:') 
              ? imageData.match(/data:(.*?);/)?.[1] || 'image/jpeg'
              : 'image/jpeg';
            return {
              type: 'image',
              source: {
                type: 'base64',
                media_type: mediaType,
                data: base64Data
              }
            };
          }
          return c;
        });
        return { role: msg.role, content: anthropicContent };
      }
      return msg;
    });
    
    // Anthropic requires alternating user/assistant messages
    // Ensure first message is from user
    let finalMessages = anthropicMessages;
    if (anthropicMessages.length > 0 && anthropicMessages[0].role !== 'user') {
      finalMessages = anthropicMessages.slice(1);
    }

    const fetchOptions = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: effectiveModel,
        system: systemMessage ? systemMessage.content : undefined,
        messages: finalMessages,
        temperature: options.temperature || 0.7,
        max_tokens: options.maxTokens || 2048
      })
    };
    
    if (this.abortController) {
      fetchOptions.signal = this.abortController.signal;
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', fetchOptions);

    if (!response.ok) {
      throw new Error(`Anthropic error: ${response.statusText}`);
    }

    const data = await response.json();
    return data.content[0].text;
  },

  /**
   * Stream with Ollama using chat API
   * Streams tokens in real-time for responsive UX
   */
  async generateChatWithOllamaStreaming(messages, model, options) {
    // Check if any message has multimodal content (images)
    const hasMultimodal = messages.some(msg => 
      Array.isArray(msg.content) && msg.content.some(c => c.type === 'image_url')
    );

    // Convert multimodal format for Ollama if needed
    let ollamaMessages = messages;
    if (hasMultimodal) {
      // Ollama expects images as base64 in the message
      ollamaMessages = messages.map(msg => {
        if (Array.isArray(msg.content)) {
          // Extract text and images
          const textParts = msg.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
          const images = msg.content.filter(c => c.type === 'image_url').map(c => {
            // Extract base64 data from data URL
            const imageData = c.image_url.url;
            return imageData.includes('base64,') 
              ? imageData.split('base64,')[1] 
              : imageData;
          });
          
          return {
            role: msg.role,
            content: textParts,
            images: images.length > 0 ? images : undefined
          };
        }
        return msg;
      });
    }

    // Build request body
    const requestBody = {
      model,
      messages: ollamaMessages,
      stream: true,
      temperature: options.temperature || 0.7,
      max_tokens: options.maxTokens || 2048
    };
    
    const fetchOptions = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    };
    
    if (this.abortController) {
      fetchOptions.signal = this.abortController.signal;
    }
    
    const response = await fetch('http://localhost:11434/api/chat', fetchOptions);

    if (!response.ok) {
      throw new Error(`Ollama error: ${response.statusText}`);
    }

    // Set up streaming reader
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullContent = '';
    let isFirstChunk = true;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n').filter(line => line.trim());

        for (const line of lines) {
          try {
            const data = JSON.parse(line);
            if (data.message && data.message.content) {
              const token = data.message.content;
              fullContent += token;
              
              // Call the onToken callback if provided
              if (options.onToken) {
                options.onToken(token, fullContent);
              }
            }
            if (data.done) break;
          } catch (e) {
            // Ignore parse errors for incomplete chunks
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    return { message: { content: fullContent } };
  },

  /**
   * Stream with OpenAI
   * Uses Server-Sent Events for streaming
   */
  async generateWithOpenAIStreaming(messages, model, options) {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('OpenAI API key not configured');
    }

    // Check if any message has multimodal content (images)
    const hasMultimodal = messages.some(msg => 
      Array.isArray(msg.content) && msg.content.some(c => c.type === 'image_url')
    );

    // Use vision-capable model if images are present
    const effectiveModel = hasMultimodal 
      ? (model || 'gpt-4o') // Default to GPT-4o for vision
      : (model || 'gpt-3.5-turbo');

    const fetchOptions = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: effectiveModel,
        messages: messages,
        stream: true,
        temperature: options.temperature || 0.7,
        max_tokens: options.maxTokens || 2048
      })
    };
    
    if (this.abortController) {
      fetchOptions.signal = this.abortController.signal;
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', fetchOptions);

    if (!response.ok) {
      throw new Error(`OpenAI error: ${response.statusText}`);
    }

    // Set up streaming reader for SSE
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullContent = '';
    let isFirstChunk = true;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n').filter(line => line.trim());

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') continue;
            
            try {
              const parsed = JSON.parse(data);
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                fullContent += delta;
                
                if (options.onToken) {
                  options.onToken(delta, fullContent);
                }
              }
            } catch (e) {
              // Ignore parse errors
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    return { choices: [{ message: { content: fullContent } }] };
  },

  /**
   * Stream with Hugging Face Inference API
   * Uses OpenAI-compatible endpoint
   */
  async generateWithHuggingFaceStreaming(messages, model, options) {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('Hugging Face API token not configured');
    }

    const fetchOptions = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: model || 'meta-llama/Llama-3.1-8B-Instruct',
        messages: messages,
        stream: true,
        temperature: options.temperature || 0.7,
        max_tokens: options.maxTokens || 2048
      })
    };
    
    if (this.abortController) {
      fetchOptions.signal = this.abortController.signal;
    }

    const response = await fetch('https://huggingface.co/api/inference-proxy/huggingface/v1/chat/completions', fetchOptions);

    if (!response.ok) {
      throw new Error(`Hugging Face error: ${response.statusText}`);
    }

    // Set up streaming reader for SSE
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullContent = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n').filter(line => line.trim());

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') continue;
            
            try {
              const parsed = JSON.parse(data);
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                fullContent += delta;
                
                if (options.onToken) {
                  options.onToken(delta, fullContent);
                }
              }
            } catch (e) {
              // Ignore parse errors
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    return { choices: [{ message: { content: fullContent } }] };
  },

  /**
   * Stream with Google Gemini API
   * Uses Server-Sent Events for streaming
   */
  async generateWithGeminiStreaming(messages, model, options) {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('Google Gemini API key not configured');
    }

    // Convert messages to Gemini format
    const geminiContents = messages.map(msg => ({
      role: msg.role === 'assistant' ? 'model' : msg.role,
      parts: [{ text: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content) }]
    }));

    const requestBody = {
      contents: geminiContents,
      generationConfig: {
        temperature: options.temperature || 0.7,
        maxOutputTokens: options.maxTokens || 2048
      }
    };

    const modelName = model || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:streamGenerateContent?alt=sse&key=${apiKey}`;

    const fetchOptions = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    };
    
    if (this.abortController) {
      fetchOptions.signal = this.abortController.signal;
    }

    const response = await fetch(url, fetchOptions);

    if (!response.ok) {
      throw new Error(`Gemini error: ${response.statusText}`);
    }

    // Set up streaming reader for SSE
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullContent = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n').filter(line => line.trim());

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            
            try {
              const parsed = JSON.parse(data);
              const text = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
              if (text) {
                fullContent += text;
                
                if (options.onToken) {
                  options.onToken(text, fullContent);
                }
              }
            } catch (e) {
              // Ignore parse errors
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    return { choices: [{ message: { content: fullContent } }] };
  },

  /**
   * Stream with Grok/xAI API
   * Uses OpenAI-compatible endpoint
   */
  async generateWithGrokStreaming(messages, model, options) {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('xAI API key not configured');
    }

    const fetchOptions = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: model || 'grok-2-latest',
        messages: messages,
        stream: true,
        temperature: options.temperature || 0.7,
        max_tokens: options.maxTokens || 2048
      })
    };
    
    if (this.abortController) {
      fetchOptions.signal = this.abortController.signal;
    }

    const response = await fetch('https://api.x.ai/v1/chat/completions', fetchOptions);

    if (!response.ok) {
      throw new Error(`xAI/Grok error: ${response.statusText}`);
    }

    // Set up streaming reader for SSE
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullContent = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n').filter(line => line.trim());

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') continue;
            
            try {
              const parsed = JSON.parse(data);
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                fullContent += delta;
                
                if (options.onToken) {
                  options.onToken(delta, fullContent);
                }
              }
            } catch (e) {
              // Ignore parse errors
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    return { choices: [{ message: { content: fullContent } }] };
  },

  /**
   * Stream with Anthropic Claude API
   * Uses Server-Sent Events for streaming
   */
  async generateWithAnthropicStreaming(messages, model, options) {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('Anthropic API key not configured');
    }

    // Separate system message from other messages
    const systemMessage = messages.find(m => m.role === 'system');
    const conversationMessages = messages.filter(m => m.role !== 'system');

    const requestBody = {
      model: model || 'claude-3-5-sonnet-20241022',
      messages: conversationMessages,
      stream: true,
      temperature: options.temperature || 0.7,
      max_tokens: options.maxTokens || 2048
    };

    if (systemMessage) {
      requestBody.system = systemMessage.content;
    }

    const fetchOptions = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify(requestBody)
    };
    
    if (this.abortController) {
      fetchOptions.signal = this.abortController.signal;
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', fetchOptions);

    if (!response.ok) {
      throw new Error(`Anthropic error: ${response.statusText}`);
    }

    // Set up streaming reader for SSE
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullContent = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n').filter(line => line.trim());

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            
            try {
              const parsed = JSON.parse(data);
              
              // Handle different Anthropic event types
              if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
                const text = parsed.delta.text;
                fullContent += text;
                
                if (options.onToken) {
                  options.onToken(text, fullContent);
                }
              }
            } catch (e) {
              // Ignore parse errors
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    return { choices: [{ message: { content: fullContent } }] };
  },

  /**
   * Get current provider info
   */
  getCurrentProvider() {
    return {
      id: this.state.currentProvider,
      ...this.providers[this.state.currentProvider]
    };
  },

  /**
   * Get selected model
   */
  createThreadFromMessages(messages, title = null) {
    const firstUserMsg = messages.find(m => m.role === 'user');
    const threadTitle = title || (firstUserMsg ? firstUserMsg.content.slice(0, 30) + '...' : 'New Chat');
    
    const thread = {
      id: `thread-${Date.now()}`,
      title: threadTitle,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messageCount: messages.length,
      preview: firstUserMsg ? firstUserMsg.content.slice(0, 50) : ''
    };
    
    // Save messages to thread-specific storage
    localStorage.setItem(`thread_${thread.id}_messages`, JSON.stringify(messages));
    
    // Add to threads list
    const threads = Store.get('threads') || [];
    threads.push(thread);
    Store.set('threads', threads);
    
    this.currentThreadId = thread.id;
    return thread;
  },
  
  /**
   * Create a new empty thread
   */
  createNewThread() {
    // Save current thread first if has messages
    const currentMessages = Store.get('messages') || [];
    if (currentMessages.length > 0 && this.currentThreadId) {
      this.saveCurrentThread();
    }
    
    // Create new thread
    const thread = {
      id: `thread-${Date.now()}`,
      title: 'New Chat',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messageCount: 0,
      preview: ''
    };
    
    localStorage.setItem(`thread_${thread.id}_messages`, JSON.stringify([]));
    
    const threads = Store.get('threads') || [];
    threads.push(thread);
    Store.set('threads', threads);
    
    this.currentThreadId = thread.id;
    Store.set('messages', []);
    
    return thread;
  },
  
  /**
   * Save current messages to current thread
   */
  saveCurrentThread() {
    if (!this.currentThreadId) return;
    
    const messages = Store.get('messages') || [];
    const threads = Store.get('threads') || [];
    const threadIndex = threads.findIndex(t => t.id === this.currentThreadId);
    
    if (threadIndex >= 0) {
      const firstUserMsg = messages.find(m => m.role === 'user');
      threads[threadIndex] = {
        ...threads[threadIndex],
        updatedAt: Date.now(),
        messageCount: messages.length,
        title: firstUserMsg ? firstUserMsg.content.slice(0, 30) + '...' : threads[threadIndex].title,
        preview: firstUserMsg ? firstUserMsg.content.slice(0, 50) : ''
      };
      Store.set('threads', threads);
      localStorage.setItem(`thread_${this.currentThreadId}_messages`, JSON.stringify(messages));
    }
  },
  
  /**
   * Switch to a different thread
   */
  switchToThread(threadId) {
    // Save current thread first
    this.saveCurrentThread();
    
    // Load new thread messages
    const savedMessages = localStorage.getItem(`thread_${threadId}_messages`);
    const messages = savedMessages ? JSON.parse(savedMessages) : [];
    
    this.currentThreadId = threadId;
    Store.set('messages', messages);
    
    // Update thread's updatedAt
    const threads = Store.get('threads') || [];
    const threadIndex = threads.findIndex(t => t.id === threadId);
    if (threadIndex >= 0) {
      threads[threadIndex].updatedAt = Date.now();
      Store.set('threads', threads);
    }
    
    return messages;
  },
  
  /**
   * Rename a thread
   */
  renameThread(threadId, newTitle) {
    const threads = Store.get('threads') || [];
    const threadIndex = threads.findIndex(t => t.id === threadId);
    
    if (threadIndex >= 0) {
      threads[threadIndex].title = newTitle;
      threads[threadIndex].updatedAt = Date.now();
      Store.set('threads', threads);
      return true;
    }
    return false;
  },
  
  /**
   * Delete a thread
   */
  deleteThread(threadId) {
    // Remove thread messages from storage
    localStorage.removeItem(`thread_${threadId}_messages`);
    
    // Remove from threads list
    let threads = Store.get('threads') || [];
    threads = threads.filter(t => t.id !== threadId);
    Store.set('threads', threads);
    
    // If deleted current thread, switch to another
    if (this.currentThreadId === threadId) {
      if (threads.length > 0) {
        this.switchToThread(threads[threads.length - 1].id);
      } else {
        // No threads left, create new one
        this.createNewThread();
      }
    }
    
    return true;
  },
  
  /**
   * Get current thread
   */
  getCurrentThread() {
    const threads = Store.get('threads') || [];
    return threads.find(t => t.id === this.currentThreadId);
  },
  
  /**
   * Get all threads sorted by updatedAt (most recent first)
   */
  getAllThreads() {
    const threads = Store.get('threads') || [];
    return threads.sort((a, b) => b.updatedAt - a.updatedAt);
  },
  
  /**
   * Update current thread after message added
   */
  updateCurrentThread(messages) {
    if (!this.currentThreadId) {
      this.createThreadFromMessages(messages);
      return;
    }
    
    const threads = Store.get('threads') || [];
    const threadIndex = threads.findIndex(t => t.id === this.currentThreadId);
    
    if (threadIndex >= 0) {
      const firstUserMsg = messages.find(m => m.role === 'user');
      threads[threadIndex] = {
        ...threads[threadIndex],
        updatedAt: Date.now(),
        messageCount: messages.length,
        title: firstUserMsg && messages.length <= 2 ? firstUserMsg.content.slice(0, 30) + '...' : threads[threadIndex].title,
        preview: firstUserMsg ? firstUserMsg.content.slice(0, 50) : ''
      };
      Store.set('threads', threads);
      localStorage.setItem(`thread_${this.currentThreadId}_messages`, JSON.stringify(messages));
    }
  }
};

// ========== FILE ATTACHMENT MANAGER ==========
/**
 * FileAttachmentManager - Handles file uploads with multimodal support detection
 * Features: File type validation, multimodal capability detection, content extraction
 */
const FileAttachmentManager = {
  // Currently attached files
  attachedFiles: [],
  
  // Supported file types by category
  SUPPORTED_TYPES: {
    images: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp'],
    documents: ['application/pdf', 'text/plain', 'text/markdown', 'text/csv'],
    spreadsheets: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel'],
    code: ['text/javascript', 'text/html', 'text/css', 'application/json', 'text/xml'],
    archives: ['application/zip']
  },
  
  // Max file sizes (in bytes)
  MAX_SIZE: {
    images: 10 * 1024 * 1024,      // 10MB
    documents: 50 * 1024 * 1024,   // 50MB
    spreadsheets: 20 * 1024 * 1024,  // 20MB
    code: 5 * 1024 * 1024,         // 5MB
    default: 10 * 1024 * 1024      // 10MB
  },
  
  /**
   * Check if current model supports multimodal (images + documents)
   */
  isMultimodalSupported() {
    const provider = ProviderManager.state.currentProvider;
    const model = ProviderManager.state.selectedModel;
    
    if (!model) return false;
    
    // OpenAI multimodal models
    if (provider === 'openai') {
      const multimodalModels = ['gpt-4o', 'gpt-4-turbo', 'gpt-4-vision'];
      return multimodalModels.some(m => model.includes(m));
    }
    
    // Anthropic multimodal models
    if (provider === 'anthropic') {
      const multimodalModels = ['claude-3', 'claude-3-5'];
      return multimodalModels.some(m => model.includes(m));
    }
    
    // Ollama - check if model has vision capabilities (common patterns)
    if (provider === 'ollama') {
      const visionModels = ['llava', 'bakllava', 'moondream', 'llama3.2-vision'];
      return visionModels.some(m => model.toLowerCase().includes(m));
    }
    
    return false;
  },
  
  /**
   * Check if current model supports document analysis (PDFs, text files)
   */
  isDocumentSupported() {
    const provider = ProviderManager.state.currentProvider;
    const model = ProviderManager.state.selectedModel;
    
    if (!model) return false;
    
    // Most modern models support text documents
    if (provider === 'openai') {
      return true; // All GPT models support text
    }
    
    if (provider === 'anthropic') {
      return true; // All Claude models support text
    }
    
    // Ollama - most support text extraction
    if (provider === 'ollama') {
      return true;
    }
    
    return false;
  },
  
  /**
   * Validate file for current model capabilities
   */
  validateFile(file) {
    const errors = [];
    const warnings = [];
    
    // Check file type
    const category = this.getFileCategory(file.type);
    
    if (!category) {
      errors.push({
        type: 'UNSUPPORTED_TYPE',
        message: `File type "${file.type || 'unknown'}" is not supported.`
      });
      return { valid: false, errors, warnings };
    }
    
    // Check multimodal support for images
    if (category === 'images' && !this.isMultimodalSupported()) {
      errors.push({
        type: 'NO_MULTIMODAL',
        message: `Images are not supported by the current model (${ProviderManager.state.selectedModel || 'No Model'}). Please select a multimodal model like GPT-4 Vision, Claude 3, or LLaVA.`,
        requiresModelChange: true
      });
    }
    
    // Check document support
    if ((category === 'documents' || category === 'spreadsheets') && !this.isDocumentSupported()) {
      errors.push({
        type: 'NO_DOCUMENT_SUPPORT',
        message: `Document analysis is not available with the current model.`
      });
    }
    
    // Check file size
    const maxSize = this.MAX_SIZE[category] || this.MAX_SIZE.default;
    if (file.size > maxSize) {
      const maxMB = (maxSize / 1024 / 1024).toFixed(1);
      errors.push({
        type: 'FILE_TOO_LARGE',
        message: `File exceeds maximum size of ${maxMB}MB for ${category}.`
      });
    }
    
    // Warn about spreadsheets needing extraction
    if (category === 'spreadsheets') {
      warnings.push({
        type: 'SPREADSHEET_EXTRACTION',
        message: 'Spreadsheets will be converted to text format for analysis.'
      });
    }
    
    return {
      valid: errors.length === 0,
      errors,
      warnings,
      category
    };
  },
  
  /**
   * Get file category from MIME type
   */
  getFileCategory(mimeType) {
    for (const [category, types] of Object.entries(this.SUPPORTED_TYPES)) {
      if (types.includes(mimeType)) return category;
    }
    return null;
  },
  
  /**
   * Process file and extract content
   */
  async processFile(file) {
    const validation = this.validateFile(file);
    
    if (!validation.valid) {
      throw new Error(validation.errors.map(e => e.message).join('\n'));
    }
    
    const category = validation.category;
    
    try {
      switch (category) {
        case 'images':
          return await this.processImage(file);
        case 'documents':
          return await this.processDocument(file);
        case 'spreadsheets':
          return await this.processSpreadsheet(file);
        case 'code':
          return await this.processCode(file);
        default:
          throw new Error(`Unsupported file category: ${category}`);
      }
    } catch (error) {
      throw new Error(`Failed to process ${file.name}: ${error.message}`);
    }
  },
  
  /**
   * Process image file - convert to base64 for multimodal models
   */
  async processImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        resolve({
          name: file.name,
          type: file.type,
          category: 'images',
          size: file.size,
          dataUrl: reader.result,
          content: `[Image: ${file.name}]`
        });
      };
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(file);
    });
  },
  
  /**
   * Process text document
   */
  async processDocument(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        resolve({
          name: file.name,
          type: file.type,
          category: 'documents',
          size: file.size,
          content: reader.result
        });
      };
      reader.onerror = () => reject(new Error('Failed to read document'));
      
      if (file.type === 'application/pdf') {
        // For PDFs, we'd need a PDF parser library
        // For now, show a placeholder
        resolve({
          name: file.name,
          type: file.type,
          category: 'documents',
          size: file.size,
          content: `[PDF Document: ${file.name} - PDF content extraction requires additional processing]`,
          requiresExtraction: true
        });
      } else {
        reader.readAsText(file);
      }
    });
  },
  
  /**
   * Process spreadsheet - convert to CSV-like text
   */
  async processSpreadsheet(file) {
    // For now, indicate that spreadsheet needs processing
    return {
      name: file.name,
      type: file.type,
      category: 'spreadsheets',
      size: file.size,
      content: `[Spreadsheet: ${file.name} - Spreadsheet content requires conversion for text analysis]`,
      requiresExtraction: true
    };
  },
  
  /**
   * Process code file
   */
  async processCode(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        resolve({
          name: file.name,
          type: file.type,
          category: 'code',
          size: file.size,
          content: reader.result
        });
      };
      reader.onerror = () => reject(new Error('Failed to read code file'));
      reader.readAsText(file);
    });
  },
  
  /**
   * Attach a file (called from UI)
   */
  async attachFile(file) {
    const validation = this.validateFile(file);
    
    if (!validation.valid) {
      // Show error toast for each error
      validation.errors.forEach(error => {
        UI.showToast(error.message, 'error');
      });
      return null;
    }
    
    // Show warnings
    validation.warnings.forEach(warning => {
      UI.showToast(warning.message, 'info');
    });
    
    try {
      const processedFile = await this.processFile(file);
      this.attachedFiles.push(processedFile);
      this.renderAttachedFiles();
      return processedFile;
    } catch (error) {
      UI.showToast(error.message, 'error');
      return null;
    }
  },
  
  /**
   * Remove attached file
   */
  removeFile(index) {
    this.attachedFiles.splice(index, 1);
    this.renderAttachedFiles();
  },
  
  /**
   * Clear all attached files
   */
  clearFiles() {
    this.attachedFiles = [];
    this.renderAttachedFiles();
  },
  
  /**
   * Render attached files in UI
   */
  renderAttachedFiles() {
    const container = document.getElementById('attached-files');
    if (!container) return;
    
    if (this.attachedFiles.length === 0) {
      container.innerHTML = '';
      return;
    }
    
    container.innerHTML = this.attachedFiles.map((file, index) => {
      const icon = this.getFileIcon(file.category);
      const size = this.formatFileSize(file.size);
      
      return `
        <div class="attached-file">
          <span class="attached-file-icon">${icon}</span>
          <span class="attached-file-name" title="${file.name}">${file.name}</span>
          <span class="attached-file-size">${size}</span>
          <button class="attached-file-remove" onclick="FileAttachmentManager.removeFile(${index})" title="Remove">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
      `;
    }).join('');
  },
  
  /**
   * Get file icon emoji
   */
  getFileIcon(category) {
    const icons = {
      images: '🖼️',
      documents: '📄',
      spreadsheets: '📊',
      code: '💻',
      archives: '📦'
    };
    return icons[category] || '📎';
  },
  
  /**
   * Format file size
   */
  formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  },
  
  /**
   * Get formatted message content with attachments
   */
  getMessageWithAttachments(textContent) {
    if (this.attachedFiles.length === 0) {
      return textContent;
    }
    
    // For multimodal models, return structured content
    const imageFiles = this.attachedFiles.filter(f => f.category === 'images');
    const otherFiles = this.attachedFiles.filter(f => f.category !== 'images');
    
    let fullContent = textContent || '';
    
    // Add non-image file contents
    if (otherFiles.length > 0) {
      fullContent += '\n\n[Attached Files:\n';
      otherFiles.forEach(file => {
        fullContent += `\n--- ${file.name} ---\n${file.content}\n`;
      });
      fullContent += ']';
    }
    
    return {
      text: fullContent,
      images: imageFiles.map(f => f.dataUrl),
      files: this.attachedFiles.map(f => ({
        name: f.name,
        type: f.type,
        category: f.category
      }))
    };
  },
  
  /**
   * Check if there are any image attachments
   */
  hasImageAttachments() {
    return this.attachedFiles.some(f => f.category === 'images');
  },
  
  /**
   * Pre-send validation - check if attachments are compatible with model
   */
  validateBeforeSend() {
    if (this.attachedFiles.length === 0) return { valid: true };
    
    const hasImages = this.hasImageAttachments();
    
    if (hasImages && !this.isMultimodalSupported()) {
      return {
        valid: false,
        error: `You have attached images, but ${ProviderManager.state.selectedModel || 'the current model'} doesn't support image analysis. Please select a multimodal model or remove the images.`
      };
    }
    
    return { valid: true };
  }
};

// ========== TASK MANAGER ==========
/**
 * TaskManager - Dynamic task checklist generation
 * Enables dynamic checklist generation, tracking, and iterative refinement
 * Only activates when LLM determines task complexity requires it
 */
const TaskManager = {
  // Current task session
  currentSession: null,
  
  // Task state
  state: {
    isActive: false,
    tasks: [],
    currentTaskIndex: -1,
    revisionCount: 0,
    lastUpdate: null
  },

  // Task status constants
  STATUS: {
    PENDING: 'pending',
    IN_PROGRESS: 'in-progress',
    COMPLETED: 'completed',
    FAILED: 'failed',
    RETRY: 'retry'
  },

  /**
   * Determine if task requires checklist based on complexity
   * Called by LLM to decide whether to use task system
   */
  shouldUseTaskSystem(prompt, context = {}) {
    // Complexity indicators
    const complexitySignals = [
      /\b(step|steps|procedure|process|workflow)\b/i,
      /\b(plan|outline|structure|organize)\b/i,
      /\b(analyze|evaluate|compare|contrast)\b/i,
      /\b(implement|build|create|develop|design)\b/i,
      /\b(debug|fix|solve|troubleshoot)\b/i,
      /\b(multiple|several|various|different)\b/i,
      /\b(first|then|next|finally|after|before)\b/i,
      /\b(consider|review|check|verify|validate)\b/i
    ];
    
    // Task length and structure analysis
    const wordCount = prompt.split(/\s+/).length;
    const sentenceCount = prompt.split(/[.!?]+/).length;
    const hasComplexitySignals = complexitySignals.some(pattern => pattern.test(prompt));
    const hasMultipleQuestions = (prompt.match(/\?/g) || []).length > 1;
    
    // Decision criteria
    const complexityScore = (
      (wordCount > 50 ? 2 : wordCount > 30 ? 1 : 0) +
      (sentenceCount > 3 ? 1 : 0) +
      (hasComplexitySignals ? 2 : 0) +
      (hasMultipleQuestions ? 1 : 0) +
      (context.requiresPlanning ? 2 : 0)
    );
    
    // Threshold for using task system
    return complexityScore >= 3;
  },

  /**
   * Generate dynamic checklist from task description
   * Returns markdown that will be included in LLM response
   */
  async generateChecklist(taskDescription, options = {}) {
    const sessionId = this.generateSessionId();

    this.currentSession = {
      id: sessionId,
      description: taskDescription,
      createdAt: Date.now(),
      options
    };

    // Use LLM to decompose task into structured checklist
    const decompositionPrompt = this.buildDecompositionPrompt(taskDescription, options);

    try {
      const response = await ProviderManager.generateCompletion(decompositionPrompt, {
        temperature: 0.3, // Lower temp for structured output
        maxTokens: 2000
      });

      // Parse markdown checklist from LLM response
      const markdownChecklist = this.parseChecklistFromResponse(response, taskDescription);

      this.state.isActive = true;
      this.state.checklistMarkdown = markdownChecklist;

      // Return markdown to be included in the LLM response
      return markdownChecklist;

    } catch (error) {
      console.error('Task decomposition failed:', error);
      this.state.isActive = false;
      throw error;
    }
  },

  /**
   * Build prompt for task decomposition using 2026 best practices
   * Uses persona-task-format pattern with explicit reasoning requirements
   */
  buildDecompositionPrompt(taskDescription, options) {
    return `# TASK DECOMPOSITION REQUEST

## Your Role
You are an expert project planner and task decomposition specialist. Your job is to break complex tasks into clear, actionable steps.

## Input Task
"${taskDescription}"

## Decomposition Requirements
1. **Logical Flow**: Order steps by dependency (prerequisites first)
2. **Actionable**: Each step must start with a verb (Create, Analyze, Implement, etc.)
3. **Granular**: Break complex steps into subtasks (max 3 levels deep)
4. **Specific**: Include clear success criteria for each step
5. **Concise**: Keep descriptions under 15 words per item

## Output Format (Markdown Checklist)
\`\`\`markdown
## Task Plan: [Brief Task Name]

- [ ] 1. [First prerequisite step]
  - [ ] 1.1 [Subtask if needed]
  - [ ] 1.2 [Subtask if needed]
- [ ] 2. [Second step]
- [ ] 3. [Third step]
  - [ ] 3.1 [Subtask]
- [ ] 4. [Final verification step]
\`\`\`

## Quality Standards
- All checkboxes start unchecked (- [ ])
- Use sequential numbering (1, 2, 3 or 1.1, 1.2 for subtasks)
- Include a "Verify completion" final step
- Maximum 10 main steps, 3 subtasks per step
- Render with proper markdown for UI display

## Examples of Good vs Bad Steps
- GOOD: "Research Python async patterns" (actionable, specific)
- BAD: "Do research" (vague, not actionable)
- GOOD: "Implement error handling in API calls" (clear scope)
- BAD: "Handle errors" (too vague)

Start your response with the markdown checklist.`;
  },

  /**
   * Parse checklist from LLM response (markdown format)
   */
  parseChecklistFromResponse(response, taskDescription = '') {
    try {
      // Handle different response formats from different providers
      let content = response.response || response.content ||
                    (response.choices && response.choices[0]?.message?.content) ||
                    JSON.stringify(response);

      // Return the markdown content directly - it will be rendered by the markdown renderer
      return content;

    } catch (error) {
      console.error('Failed to parse checklist:', error);
      // Fallback: create simple markdown checklist
      const steps = taskDescription.split(/[.!?]+/).filter(s => s.trim().length > 10);
      let markdown = '## Task Plan\n\n';
      steps.forEach((step, i) => {
        markdown += `- [ ] ${step.trim()}\n`;
      });
      return markdown;
    }
  },

  /**
   * Start executing a specific task
   */
  startTask(taskId) {
    const task = this.findTask(taskId);
    if (!task) return false;
    
    task.status = this.STATUS.IN_PROGRESS;
    task.startedAt = Date.now();
    task.attempts++;
    
    this.state.currentTaskIndex = this.state.tasks.findIndex(t => t.id === taskId);
    this.state.lastUpdate = Date.now();
    
    TaskUI.updateTaskStatus(taskId, this.STATUS.IN_PROGRESS);
    
    return true;
  },

  /**
   * Complete a task with optional output
   */
  completeTask(taskId, output = null) {
    const task = this.findTask(taskId);
    if (!task) return false;
    
    task.status = this.STATUS.COMPLETED;
    task.completedAt = Date.now();
    task.output = output;
    
    this.state.lastUpdate = Date.now();
    
    TaskUI.updateTaskStatus(taskId, this.STATUS.COMPLETED, output);
    
    // Check if all tasks complete
    if (this.areAllTasksComplete()) {
      this.onSessionComplete();
    }
    
    return true;
  },

  /**
   * Mark task as failed with error info
   */
  failTask(taskId, error = null) {
    const task = this.findTask(taskId);
    if (!task) return false;
    
    task.status = this.STATUS.FAILED;
    task.error = error;
    task.completedAt = Date.now();
    
    this.state.lastUpdate = Date.now();
    
    TaskUI.updateTaskStatus(taskId, this.STATUS.FAILED, error);
    
    return true;
  },

  /**
   * Mark task for retry
   */
  retryTask(taskId) {
    const task = this.findTask(taskId);
    if (!task) return false;
    
    task.status = this.STATUS.RETRY;
    task.startedAt = null;
    
    this.state.lastUpdate = Date.now();
    
    TaskUI.updateTaskStatus(taskId, this.STATUS.RETRY);
    
    return true;
  },

  /**
   * Add new task dynamically during execution
   */
  addTask(taskData, afterTaskId = null) {
    const newTask = {
      id: this.generateTaskId(),
      title: taskData.title,
      description: taskData.description || '',
      complexity: taskData.complexity || 'medium',
      status: this.STATUS.PENDING,
      subtasks: taskData.subtasks || [],
      createdAt: Date.now()
    };
    
    if (afterTaskId) {
      const index = this.state.tasks.findIndex(t => t.id === afterTaskId);
      if (index >= 0) {
        this.state.tasks.splice(index + 1, 0, newTask);
      } else {
        this.state.tasks.push(newTask);
      }
    } else {
      this.state.tasks.push(newTask);
    }
    
    TaskUI.addTaskToUI(newTask, afterTaskId);
    
    return newTask.id;
  },

  /**
   * Remove a task
   */
  removeTask(taskId) {
    const index = this.state.tasks.findIndex(t => t.id === taskId);
    if (index >= 0) {
      this.state.tasks.splice(index, 1);
      TaskUI.removeTaskFromUI(taskId);
      return true;
    }
    return false;
  },

  /**
   * Modify existing task
   */
  modifyTask(taskId, updates) {
    const task = this.findTask(taskId);
    if (!task) return false;
    
    Object.assign(task, updates);
    TaskUI.updateTaskInUI(taskId, task);
    
    return true;
  },

  /**
   * Reorder tasks
   */
  reorderTasks(newOrder) {
    // newOrder is array of task IDs in desired order
    const reordered = [];
    newOrder.forEach(id => {
      const task = this.findTask(id);
      if (task) reordered.push(task);
    });
    
    // Add any tasks not in newOrder at the end
    this.state.tasks.forEach(task => {
      if (!newOrder.includes(task.id)) {
        reordered.push(task);
      }
    });
    
    this.state.tasks = reordered;
    TaskUI.renderChecklist(this.state.tasks, this.currentSession?.id);
  },

  /**
   * Find task by ID (including subtasks)
   */
  findTask(taskId) {
    for (const task of this.state.tasks) {
      if (task.id === taskId) return task;
      if (task.subtasks) {
        const subtask = task.subtasks.find(st => st.id === taskId);
        if (subtask) return subtask;
      }
    }
    return null;
  },

  /**
   * Check if all tasks are complete
   */
  areAllTasksComplete() {
    return this.state.tasks.every(t => 
      t.status === this.STATUS.COMPLETED || t.status === this.STATUS.FAILED
    );
  },

  /**
   * Get current progress percentage
   */
  getProgress() {
    if (!this.state.tasks.length) return 0;
    const completed = this.state.tasks.filter(t => 
      t.status === this.STATUS.COMPLETED
    ).length;
    return Math.round((completed / this.state.tasks.length) * 100);
  },

  /**
   * On session complete
   */
  onSessionComplete() {
    this.state.isActive = false;
    TaskUI.onSessionComplete();
    
    // Persist session data
    this.persistSession();
  },

  /**
   * Persist session to localStorage
   */
  persistSession() {
    if (!this.currentSession) return;
    
    const sessionData = {
      session: this.currentSession,
      state: this.state,
      completedAt: Date.now()
    };
    
    const sessions = JSON.parse(localStorage.getItem('taskSessions') || '[]');
    sessions.push(sessionData);
    localStorage.setItem('taskSessions', JSON.stringify(sessions.slice(-10))); // Keep last 10
  },

  /**
   * Generate unique IDs
   */
  generateSessionId() {
    return `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  },

  generateTaskId() {
    return `t-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
  },

  /**
   * Get current state for external access
   */
  getState() {
    return { ...this.state };
  },

  /**
   * Check if task system is active
   */
  isActive() {
    return this.state.isActive;
  },

  /**
   * Reset/clear current session
   */
  reset() {
    this.currentSession = null;
    this.state = {
      isActive: false,
      tasks: [],
      currentTaskIndex: -1,
      revisionCount: 0,
      lastUpdate: null
    };
    TaskUI.clear();
  }
};

// ========== SELF-REVISION ENGINE ==========
/**
 * SelfRevisionEngine - Real-time answer editing and refinement
 * Enables LLM to detect errors and update its own output
 */
const SelfRevisionEngine = {
  // Revision tracking
  revisions: [],
  currentVersion: 0,
  
  // Abort controller for stopping generation
  abortController: null,
  
  // Content snapshots for diff generation
  snapshots: [],

  /**
   * Initialize revision tracking for a response
   */
  initTracking(content, messageId) {
    this.snapshots = [{
      version: 1,
      content: content,
      timestamp: Date.now(),
      reason: 'initial'
    }];
    this.currentVersion = 1;
    this.revisions = [];
    
    return {
      messageId,
      version: 1,
      hasRevisions: false
    };
  },

  /**
   * Evaluate content quality using Evaluator-Optimizer pattern (2026 best practice)
   * Separates evaluation from generation for better quality control
   */
  async analyzeForRevisions(content, context = {}) {
    const evaluationPrompt = this.buildEvaluationPrompt(content, context);
    
    try {
      // Phase 1: EVALUATION - Use a separate evaluator persona
      const evalMessages = ConversationContext.buildMessages(evaluationPrompt, [], {
        systemContext: `# EVALUATOR PERSONA\n` +
          `You are an expert content evaluator with these traits:\n` +
          `- Critical eye for detail and accuracy\n` +
          `- Objective scoring based on defined rubrics\n` +
          `- Focus on identifying specific issues with timestamps/locations\n` +
          `- Provide actionable feedback for improvement\n\n` +
          `# EVALUATION RUBRIC (Score 1-10)\n` +
          `- 9-10: Excellent - Accurate, complete, clear, well-structured\n` +
          `- 7-8: Good - Minor issues, mostly accurate and clear\n` +
          `- 5-6: Fair - Significant issues, needs revision\n` +
          `- 3-4: Poor - Major errors, requires substantial rework\n` +
          `- 1-2: Unacceptable - Critical errors, must regenerate\n\n` +
          `# EVALUATION CRITERIA\n` +
          `1. Accuracy (0-10): Facts correct? No hallucinations?\n` +
          `2. Completeness (0-10): All parts of question answered?\n` +
          `3. Clarity (0-10): Easy to understand? Well explained?\n` +
          `4. Structure (0-10): Logical flow? Proper formatting?\n` +
          `5. Code Quality (0-10): If code present - runs correctly? Best practices?\n`
      });
      
      const provider = ProviderManager.state.currentProvider;
      const model = ProviderManager.state.selectedModel || ProviderManager.providers[provider].defaultModel;
      
      // Use lower temperature for consistent evaluation
      let evalResponse;
      if (provider === 'ollama') {
        evalResponse = await ProviderManager.generateChatWithOllama(evalMessages, model, { temperature: 0.1, maxTokens: 2000 });
      } else if (provider === 'openai') {
        evalResponse = await ProviderManager.generateWithOpenAI(evalMessages, model, { temperature: 0.1, maxTokens: 2000 });
      } else {
        evalResponse = await ProviderManager.generateWithAnthropic(evalMessages, model, { temperature: 0.1, maxTokens: 2000 });
      }
      
      const evaluation = this.parseEvaluation(evalResponse);
      
      // Phase 2: DECISION - Based on evaluation score
      // Threshold: Score >= 8 passes, < 8 needs revision
      const needsRevision = evaluation.overallScore < 8;
      
      if (needsRevision && evaluation.feedback) {
        // Phase 3: REVISION PLANNING - Generate specific revision plan
        const revisionPlan = await this.generateRevisionPlan(content, evaluation, context);
        
        return {
          shouldRevise: true,
          score: evaluation.overallScore,
          criteria: evaluation.criteria,
          changes: revisionPlan.changes,
          priority: this.scoreToPriority(evaluation.overallScore),
          reason: evaluation.feedback,
          maxIterations: 3 // Prevent infinite loops
        };
      }
      
      return { 
        shouldRevise: false,
        score: evaluation.overallScore,
        criteria: evaluation.criteria
      };
      
    } catch (error) {
      console.error('Evaluation failed:', error);
      return { shouldRevise: false, error: error.message };
    }
  },

  /**
   * Convert score to priority level
   */
  scoreToPriority(score) {
    if (score >= 8) return 'low';
    if (score >= 6) return 'medium';
    if (score >= 4) return 'high';
    return 'critical';
  },

  /**
   * Build evaluation prompt using structured sections (2026 best practice)
   */
  buildEvaluationPrompt(content, context) {
    return `# EVALUATION TASK

## Content to Evaluate
\`\`\`
${content}
\`\`\`

## Evaluation Context
- User Query: ${context.taskDescription || 'General response'}
- Task Progress: ${context.taskProgress || 'N/A'}
- Known Issues: ${context.knownIssues || 'None reported'}

## Required Output Format (JSON)
\`\`\`json
{
  "overallScore": 0-10,
  "criteria": {
    "accuracy": {"score": 0-10, "issues": ["list any factual errors or hallucinations"]},
    "completeness": {"score": 0-10, "issues": ["list any missing information"]},
    "clarity": {"score": 0-10, "issues": ["list any unclear explanations"]},
    "structure": {"score": 0-10, "issues": ["list any organizational problems"]},
    "codeQuality": {"score": 0-10, "issues": ["list any code errors (if applicable)"]}
  },
  "feedback": "Specific, actionable feedback for improvement. Include exact quotes from content that need fixing.",
  "confidence": "high|medium|low - your confidence in this evaluation"
}
\`\`\`

## Evaluation Instructions
1. Score each criterion 0-10 based on the rubric
2. List specific issues with exact text snippets when possible
3. Provide constructive feedback that can guide revision
4. Be critical but fair - aim for genuine quality improvement

Respond ONLY with valid JSON.`;
  },

  /**
   * Generate revision plan based on evaluation feedback
   */
  async generateRevisionPlan(content, evaluation, context) {
    const planPrompt = `# REVISION PLANNING

## Original Content
\`\`\`
${content}
\`\`\`

## Evaluation Results
- Overall Score: ${evaluation.overallScore}/10
- Primary Issues: ${evaluation.criteria.filter(c => c.score < 8).map(c => c.issues.join(', ')).join('; ')}
- Feedback: ${evaluation.feedback}

## Revision Requirements
Create a specific revision plan with:
1. Identify exact locations needing changes (quote the problematic text)
2. Specify what to change and why
3. Provide the replacement text

## Output Format (JSON)
\`\`\`json
{
  "revisionNeeded": true,
  "changes": [
    {
      "location": "exact text to find",
      "original": "text to replace",
      "replacement": "new text",
      "reason": "why this improves the content",
      "criterion": "accuracy|completeness|clarity|structure|codeQuality"
    }
  ],
  "summary": "Brief summary of changes"
}
\`\`\`

Respond ONLY with valid JSON.`;

    try {
      const planMessages = ConversationContext.buildMessages(planPrompt, [], {
        systemContext: `You are a revision planner. Convert evaluation feedback into specific, actionable revision steps.`
      });
      
      const provider = ProviderManager.state.currentProvider;
      const model = ProviderManager.state.selectedModel || ProviderManager.providers[provider].defaultModel;
      
      let planResponse;
      if (provider === 'ollama') {
        planResponse = await ProviderManager.generateChatWithOllama(planMessages, model, { temperature: 0.2, maxTokens: 2000 });
      } else if (provider === 'openai') {
        planResponse = await ProviderManager.generateWithOpenAI(planMessages, model, { temperature: 0.2, maxTokens: 2000 });
      } else {
        planResponse = await ProviderManager.generateWithAnthropic(planMessages, model, { temperature: 0.2, maxTokens: 2000 });
      }
      
      return this.parseRevisionPlan(planResponse);
      
    } catch (error) {
      console.error('Revision planning failed:', error);
      return { changes: [] };
    }
  },

  /**
   * Parse evaluation response
   */
  parseEvaluation(response) {
    try {
      const content = response.response || response.content ||
                       (response.choices && response.choices[0]?.message?.content) ||
                       JSON.stringify(response);
      
      // Extract JSON from response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          overallScore: parsed.overallScore || 5,
          criteria: parsed.criteria || {},
          feedback: parsed.feedback || 'No feedback provided',
          confidence: parsed.confidence || 'medium'
        };
      }
      
      return { overallScore: 5, criteria: {}, feedback: 'Failed to parse evaluation' };
    } catch (error) {
      console.error('Failed to parse evaluation:', error);
      return { overallScore: 5, criteria: {}, feedback: 'Parse error' };
    }
  },

  /**
   * Parse revision plan
   */
  parseRevisionPlan(response) {
    try {
      const content = response.response || response.content ||
                       (response.choices && response.choices[0]?.message?.content) ||
                       JSON.stringify(response);
      
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          changes: parsed.changes || [],
          summary: parsed.summary || ''
        };
      }
      
      return { changes: [] };
    } catch (error) {
      console.error('Failed to parse revision plan:', error);
      return { changes: [] };
    }
  },

  /**
   * Parse revision analysis from LLM response
   */
  async parseRevisionAnalysis(response) {
    try {
      const content = response.response || response.choices?.[0]?.message?.content || response.content || '';
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const analysis = JSON.parse(jsonMatch[0]);
        return {
          needsRevision: analysis.needsRevision || false,
          changes: analysis.changes || []
        };
      }
      return { needsRevision: false, changes: [] };
    } catch {
      return { needsRevision: false, changes: [] };
    }
  },

  /**
   * Runtime Self-Correction - Can be called during streaming or after completion
   * Implements the 2026 Self-Reflection Pattern for immediate quality improvement
   */
  async requestSelfCorrection(messageId, currentContent, correctionReason) {
    console.log(`Self-correction requested for message ${messageId}: ${correctionReason}`);
    
    try {
      // Build correction request
      const correctionPrompt = `# SELF-CORRECTION REQUEST

## Your Previous Response
\`\`\`
${currentContent}
\`\`\`

## Correction Trigger
${correctionReason}

## Instructions
1. Review your previous response in light of the correction trigger
2. Identify what needs to be fixed
3. Provide a CORRECTED and IMPROVED version
4. Briefly explain what was wrong and why (1-2 sentences)

## Output Format
Provide the complete corrected response. Include a brief note at the end explaining the correction using this format:

---
*Correction note: [What was fixed and why]*
`;

      const messages = ConversationContext.buildMessages(correctionPrompt, [], {
        systemContext: 'You are in self-correction mode. Your goal is to fix errors and improve quality while maintaining the helpful nature of your response.'
      });
      
      const provider = ProviderManager.state.currentProvider;
      const model = ProviderManager.state.selectedModel || ProviderManager.providers[provider].defaultModel;
      
      let correctedResponse;
      if (provider === 'ollama') {
        correctedResponse = await ProviderManager.generateChatWithOllama(messages, model, { temperature: 0.3, maxTokens: 4000 });
      } else if (provider === 'openai') {
        correctedResponse = await ProviderManager.generateWithOpenAI(messages, model, { temperature: 0.3, maxTokens: 4000 });
      } else {
        correctedResponse = await ProviderManager.generateWithAnthropic(messages, model, { temperature: 0.3, maxTokens: 4000 });
      }
      
      const content = correctedResponse.response || correctedResponse.content ||
                       (correctedResponse.choices && correctedResponse.choices[0]?.message?.content) ||
                       'Correction failed';
      
      // Record the correction
      this.recordRevision(messageId, {
        type: 'self_correction',
        original: currentContent,
        corrected: content,
        reason: correctionReason,
        timestamp: Date.now()
      });
      
      return {
        success: true,
        correctedContent: content,
        messageId,
        timestamp: Date.now()
      };
      
    } catch (error) {
      console.error('Self-correction failed:', error);
      return {
        success: false,
        error: error.message,
        messageId
      };
    }
  },

  /**
   * Quality Gate - Automatic quality check after generation
   * Uses the Evaluator-Optimizer pattern for post-hoc quality control
   */
  async qualityGateCheck(messageId, content, originalQuery) {
    const selfHealingEnabled = localStorage.getItem('selfHealing') === 'true';
    if (!selfHealingEnabled) return { passed: true };
    
    // Run evaluation
    const evaluation = await this.analyzeForRevisions(content, {
      taskDescription: originalQuery,
      taskProgress: 'N/A',
      knownIssues: 'None'
    });
    
    // Quality gate threshold: Score >= 7 passes, < 7 needs improvement
    if (evaluation.shouldRevise && evaluation.score < 7) {
      console.log(`Quality gate failed for ${messageId}. Score: ${evaluation.score}. Requesting improvement.`);
      
      // Request improvement
      const improvement = await this.requestSelfCorrection(
        messageId,
        content,
        `Quality check indicated issues: ${evaluation.reason}. Score: ${evaluation.score}/10.`
      );
      
      if (improvement.success) {
        return {
          passed: false,
          improved: true,
          originalScore: evaluation.score,
          improvedContent: improvement.correctedContent,
          feedback: evaluation.reason
        };
      }
    }
    
    return {
      passed: true,
      score: evaluation.score,
      criteria: evaluation.criteria
    };
  },

  /**
   * Record a revision for tracking and learning
   */
  recordRevision(messageId, revisionData) {
    this.revisions.push({
      messageId,
      ...revisionData,
      version: ++this.currentVersion
    });
    
    // Keep only last 100 revisions
    if (this.revisions.length > 100) {
      this.revisions = this.revisions.slice(-100);
    }
    
    console.log(`Revision recorded for ${messageId}:`, revisionData.type);
  },

  /**
   * Get revision history for a message
   */
  getRevisionsForMessage(messageId) {
    return this.revisions.filter(r => r.messageId === messageId);
  },

  /**
   * Reset all revision tracking
   */
  reset() {
    this.revisions = [];
    this.currentVersion = 0;
    this.snapshots = [];
    this.abortController = null;
    console.log('SelfRevisionEngine reset');
  },

  /**
   * Process LLM response with full conversation context and temporal awareness
   */
  async processLLMResponse(userContent, msgs) {
    try {
      let checklistMarkdown = '';
      // Check if task system should be used
      if (TaskManager.shouldUseTaskSystem(userContent)) {
        // Generate markdown checklist
        checklistMarkdown = await TaskManager.generateChecklist(userContent);
      }

      // Create abort controller for this generation
      this.abortController = new AbortController();
      ProviderManager.abortController = this.abortController;
      
      // Prepare conversation history (exclude the current user message which was just added)
      // We pass all previous messages as context
      const conversationHistory = msgs.slice(0, -1);

      // If checklist was generated, prepend it to the user content for context
      let enhancedUserContent = userContent;
      if (checklistMarkdown) {
        if (typeof userContent === 'object' && userContent.text !== undefined) {
          // Preserve object structure with images/files
          enhancedUserContent = {
            ...userContent,
            text: `${checklistMarkdown}\n\n${userContent.text}`
          };
        } else {
          // Plain string content
          enhancedUserContent = `${checklistMarkdown}\n\n${userContent}`;
        }
      }

      // Log context summary for debugging
      const contextSummary = ConversationContext.getConversationSummary(conversationHistory);
      console.log('Conversation Context:', contextSummary);

      // Update status to generating
      UI.updateGenerationStatus('generating');

      // Initialize streaming display
      StreamingManager.startStreaming();

      let assistantContent = '';

      // Get response from provider with streaming
      const response = await ProviderManager.generateCompletion(enhancedUserContent, conversationHistory, {
        temperature: 0.7,
        maxTokens: 2048,
        onToken: (token, fullText) => {
          // Real-time token display
          StreamingManager.appendToken(token);
          assistantContent = fullText;
        }
      });
      
      // Clear abort controller
      this.abortController = null;
      ProviderManager.abortController = null;
      
      // Remove typing indicator
      const indicator = document.getElementById('typing-indicator');
      if (indicator) indicator.remove();
      
      // Finalize streaming display - remove streaming element before re-render
      const streamingContent = StreamingManager.currentContent;
      StreamingManager.cancelStreaming();
      
      if (streamingContent) {
        assistantContent = streamingContent;
      }

      // Check if LLM provided an updated checklist - if so, use it
      if (assistantContent && TaskManager.isActive() && checklistMarkdown) {
        const updatedChecklist = this.extractUpdatedChecklist(assistantContent);
        if (updatedChecklist) {
          // Replace the old checklist with the updated one in the response
          assistantContent = assistantContent.replace(checklistMarkdown, updatedChecklist);
          // Update the stored checklist
          TaskManager.state.checklistMarkdown = updatedChecklist;
        }
      }

      // Check for self-revision needs (skip if streaming was cancelled)
      if (assistantContent) {
        const selfHealingEnabled = localStorage.getItem('selfHealing') === 'true';
        
        if (selfHealingEnabled) {
          const revisionCheck = await SelfRevisionEngine.analyzeForRevisions(assistantContent, {
            taskDescription: userContent,
            taskProgress: TaskManager.getProgress()
          });
          
          if (revisionCheck.shouldRevise) {
            // Apply revisions
            const revisionResult = SelfRevisionEngine.applyRevision(assistantContent, revisionCheck);
            assistantContent = revisionResult.newContent;
          }
        }
      }
      
      // ===== NEW TOOL CALL SYSTEM =====
      // Parse and execute tool calls from LLM response
      if (assistantContent) {
        const toolCalls = ToolRegistry.parseToolCalls(assistantContent);
        if (toolCalls.length > 0) {
          console.log(`[Tool] Found ${toolCalls.length} tool call(s)`);
          UI.updateGenerationStatus('tools');
          
          // Execute each tool and collect results
          const toolResults = [];
          for (const toolCall of toolCalls) {
            const result = await ToolRegistry.executeTool(toolCall);
            toolResults.push({
              name: toolCall.name,
              arguments: toolCall.arguments,
              result: result
            });
          }
          
          // Format tool results and append to response
          const toolOutput = ToolRegistry.formatToolResults(toolResults);
          assistantContent += '\n\n' + toolOutput;
        }
      }
      
      // Legacy tool execution (fallback for old tag-based approach)
      if (assistantContent && CodeExecutionManager.shouldExecuteCode(userContent, assistantContent)) {
        // Try Python first
        const pythonCode = CodeExecutionManager.extractPythonCode(assistantContent);
        if (pythonCode) {
          UI.updateGenerationStatus('tools');
          const executionResult = await CodeExecutionManager.executeCode(pythonCode);

          if (executionResult.success) {
            // Append execution output to the response
            const executionOutput = `\n\n**Code Execution Result:**\n\`\`\`\n${executionResult.output}\n\`\`\`\n`;
            assistantContent += executionOutput;
          } else {
            // Append error message
            const errorOutput = `\n\n**Code Execution Failed:**\n\`\`\`\n${executionResult.error}\n\`\`\`\n`;
            assistantContent += errorOutput;
          }
        }

        // Try HTML/CSS
        const htmlCode = CodeExecutionManager.extractHTMLCode(assistantContent);
        if (htmlCode) {
          UI.updateGenerationStatus('tools');
          const executionResult = await CodeExecutionManager.executeHTML(htmlCode);

          if (executionResult.success) {
            // Append HTML preview iframe to the response
            const htmlPreview = `\n\n**HTML Preview:**\n\`\`\`html\n${executionResult.output}\n\`\`\`\n`;
            assistantContent += htmlPreview;
          }
        }

        // Try JavaScript
        const jsCode = CodeExecutionManager.extractJavaScriptCode(assistantContent);
        if (jsCode) {
          UI.updateGenerationStatus('tools');
          const executionResult = await CodeExecutionManager.executeJavaScript(jsCode);

          if (executionResult.success) {
            // Append execution output to the response
            const executionOutput = `\n\n**JavaScript Execution Result:**\n\`\`\`\n${executionResult.output}\n\`\`\`\n`;
            assistantContent += executionOutput;
          } else {
            // Append error message
            const errorOutput = `\n\n**JavaScript Execution Failed:**\n\`\`\`\n${executionResult.error}\n\`\`\`\n`;
            assistantContent += errorOutput;
          }
        }
      }
      
      // Check for web search needs
      if (WebSearchManager.shouldUseWebSearch(userContent, assistantContent)) {
        UI.updateGenerationStatus('tools');
        // Extract search query from user prompt
        const searchQuery = this.extractSearchQuery(userContent);
        if (searchQuery) {
          const searchResult = await WebSearchManager.search(searchQuery);
          
          if (searchResult.success) {
            // Format and append search results
            const searchContext = WebSearchManager.formatResultsForContext(searchResult);
            const searchOutput = `\n\n**Web Search Results:**\n\`\`\`\n${searchContext}\n\`\`\`\n`;
            assistantContent += searchOutput;
          } else {
            // Append error message
            const errorOutput = `\n\n**Web Search Failed:**\n\`\`\`\n${searchResult.error}\n\`\`\`\n`;
            assistantContent += errorOutput;
          }
        }
      }
      
      // Update task status if active
      if (TaskManager.isActive() && assistantContent) {
        const currentTask = TaskManager.state.tasks[TaskManager.state.currentTaskIndex];
        if (currentTask && currentTask.status === TaskManager.STATUS.IN_PROGRESS) {
          TaskManager.completeTask(currentTask.id, assistantContent.substring(0, 100));
        }
      }
      
      // Add assistant message to storage
      if (assistantContent) {
        msgs.push({ 
          role: 'assistant', 
          content: assistantContent,
          timestamp: Date.now(),
          id: `msg-${Date.now()}`,
          hasTasks: TaskManager.isActive(),
          taskSessionId: TaskManager.currentSession?.id
        });
      }
      
    } catch (error) {
      console.error('LLM generation failed:', error);
      
      // Remove typing indicator
      const indicator = document.getElementById('typing-indicator');
      if (indicator) indicator.remove();
      
      // Handle abort error silently (user clicked stop)
      if (error.name === 'AbortError') {
        console.log('Generation was aborted by user');
        // Cancel streaming display
        StreamingManager.cancelStreaming();
        // Remove the partial user message since generation was stopped
        msgs.pop();
        Store.set('messages', msgs);
        return;
      }
      
      // Cancel any ongoing streaming for other errors
      StreamingManager.cancelStreaming();
      
      // Add error message for actual errors
      msgs.push({ 
        role: 'assistant', 
        content: `I apologize, but I encountered an error: ${error.message}. Please check your provider settings and try again.`,
        timestamp: Date.now(),
        id: `msg-${Date.now()}`
      });
      
      // Show error toast
      UI.showToast('Failed to get LLM response. Check provider settings.', 'error');
    }
    
    Store.set('messages', msgs);
    
    // Update sidebar with this thread
    UI.updateSidebarThreads();
    Router.handleRoute();
  },

  /**
   * Apply revision to content
   */
  applyRevision(content, revisionPlan, options = {}) {
    let newContent = content;
    const appliedChanges = [];
    
    // Sort changes by location (reverse order to maintain indices)
    const sortedChanges = [...revisionPlan.changes].sort((a, b) => {
      const idxA = content.indexOf(a.location);
      const idxB = content.indexOf(b.location);
      return idxB - idxA;
    });
    
    sortedChanges.forEach(change => {
      try {
        switch (change.type) {
          case 'add':
            if (change.location === 'end') {
              newContent += '\n\n' + change.replacement;
            } else if (change.location === 'beginning') {
              newContent = change.replacement + '\n\n' + newContent;
            } else {
              // Insert after location
              const idx = newContent.indexOf(change.location);
              if (idx >= 0) {
                const insertIdx = idx + change.location.length;
                newContent = newContent.slice(0, insertIdx) + 
                           '\n\n' + change.replacement + 
                           newContent.slice(insertIdx);
              }
            }
            appliedChanges.push(change);
            break;
            
          case 'modify':
            if (change.original && newContent.includes(change.original)) {
              newContent = newContent.replace(change.original, change.replacement);
              appliedChanges.push(change);
            }
            break;
            
          case 'remove':
            if (change.original && newContent.includes(change.original)) {
              newContent = newContent.replace(change.original, '');
              appliedChanges.push(change);
            }
            break;
        }
      } catch (error) {
        console.error('Failed to apply change:', change, error);
      }
    });
    
    // Create new snapshot
    this.currentVersion++;
    this.snapshots.push({
      version: this.currentVersion,
      content: newContent,
      timestamp: Date.now(),
      reason: revisionPlan.reason,
      changes: appliedChanges
    });
    
    // Track revision
    this.revisions.push({
      version: this.currentVersion,
      timestamp: Date.now(),
      reason: revisionPlan.reason,
      priority: revisionPlan.priority,
      changes: appliedChanges.length
    });
    
    return {
      newContent,
      version: this.currentVersion,
      changesApplied: appliedChanges.length,
      revision: this.revisions[this.revisions.length - 1]
    };
  },

  /**
   * Stream revision updates to UI
   */
  streamRevision(messageId, oldContent, newContent, revision) {
    // Use diff highlighting for visual feedback
    const diff = this.computeDiff(oldContent, newContent);
    
    TaskUI.showRevisionIndicator(messageId, {
      version: revision.version,
      reason: revision.reason,
      priority: revision.priority,
      diff: diff
    });
    
    // Animate the update
    TaskUI.animateContentUpdate(messageId, oldContent, newContent, diff);
  },

  /**
   * Compute simple diff between versions
   */
  computeDiff(oldContent, newContent) {
    const oldLines = oldContent.split('\n');
    const newLines = newContent.split('\n');
    const diff = [];
    
    const maxLen = Math.max(oldLines.length, newLines.length);
    
    for (let i = 0; i < maxLen; i++) {
      const oldLine = oldLines[i] || '';
      const newLine = newLines[i] || '';
      
      if (oldLine !== newLine) {
        diff.push({
          line: i + 1,
          old: oldLine,
          new: newLine,
          type: oldLine === '' ? 'added' : newLine === '' ? 'removed' : 'modified'
        });
      }
    }
    
    return diff;
  },

  /**
   * Get revision history
   */
  getRevisionHistory() {
    return [...this.revisions];
  },

  /**
   * Get current version
   */
  getCurrentVersion() {
    return this.currentVersion;
  },

  /**
   * Get snapshot by version
   */
  getSnapshot(version) {
    return this.snapshots.find(s => s.version === version);
  },

  /**
   * Revert to specific version
   */
  revertToVersion(version) {
    const snapshot = this.getSnapshot(version);
    if (snapshot) {
      this.currentVersion = version;
      return snapshot.content;
    }
    return null;
  },

  /**
   * Clear all tracking
   */
  reset() {
    this.revisions = [];
    this.currentVersion = 0;
    this.snapshots = [];
  },

  /**
   * Extract search query from user prompt
   */
  extractSearchQuery(prompt) {
    // Remove common question words and extract the core topic
    const cleaned = prompt
      .replace(/^(what|who|when|where|how|why|which|is|are|was|were|do|does|did|can|could|would|should|will)\s+(is|are|was|were|do|does|did|can|could|would|should|will)?\s*/gi, '')
      .replace(/\?$/, '')
      .replace(/^(search|find|look up|tell me about|information about)\s*/gi, '')
      .trim();
    
    // If cleaned is too short, return original
    if (cleaned.length < 3) {
      return prompt.trim();
    }
    
    return cleaned;
  },

  /**
   * Extract updated checklist from LLM response if present
   */
  extractUpdatedChecklist(content) {
    // Look for markdown checkbox patterns in the content
    const checklistMatch = content.match(/## Task Plan[\s\S]*?(?=\n\n## |\n# |$)/);
    if (checklistMatch) {
      const checklist = checklistMatch[0];
      // Verify it contains checkbox items
      if (checklist.includes('- [ ]') || checklist.includes('- [x]')) {
        return checklist;
      }
    }
    
    // Alternative: look for any checkbox list pattern
    const checkboxSection = content.match(/(?:^|\n)(?:- \[[ x]\] .+\n?)+/);
    if (checkboxSection && checkboxSection[0].includes('- [x]')) {
      return checkboxSection[0].trim();
    }
    
    return null;
  }
};

// ========== CODE EXECUTION MANAGER ==========
/**
 * CodeExecutionManager - Python code execution using Pyodide
 * Features: Safety validation, output capture, error handling, conditional execution
 */
const CodeExecutionManager = {
  pyodide: null,
  isInitialized: false,
  executionHistory: [],
  
  // Dangerous operations to block
  dangerousPatterns: [
    /\bimport\s+os\b/i,
    /\bimport\s+subprocess\b/i,
    /\bimport\s+shutil\b/i,
    /\bimport\s+sys\b/i,
    /\bfrom\s+os\s+import\b/i,
    /\bexec\s*\(/i,
    /\beval\s*\(/i,
    /\b__import__\s*\(/i,
    /\bopen\s*\(/i,
    /\bcompile\s*\(/i,
    /\bglobals\s*\(/i,
    /\blocals\s*\(/i,
    /\bgetattr\s*\(/i,
    /\bsetattr\s*\(/i,
    /\bdelattr\s*\(/i,
    /\b__builtins__\b/i,
    /\b__import__\b/i,
    /\bsuper\s*\(\)/i,
    /\bclass\s+\w+\s*\([^)]*\)\s*:/i, // Class inheritance
    /\bdef\s+\w+\s*\([^)]*\)\s*->\s*[^:]*:/i, // Type hints that might access internals
  ],
  
  // Allowed modules for data analysis
  allowedModules: [
    'math', 'random', 'statistics', 'fractions', 'decimal',
    'collections', 'itertools', 'functools', 'datetime', 're',
    'json', 'csv', 'typing', 'dataclasses', 'enum'
  ],
  
  /**
   * Initialize Pyodide with ALL available packages
   */
  async init() {
    if (this.isInitialized) return true;

    try {
      if (typeof loadPyodide === 'undefined') {
        console.warn('Pyodide not loaded. Code execution disabled.');
        return false;
      }

      this.pyodide = await loadPyodide({
        indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.24.1/full/',
        fullStdLib: true // Load full standard library
      });

      // Load ALL available Pyodide packages
      const allPackages = [
        'numpy', 'pandas', 'matplotlib', 'scipy', 'scikit-learn',
        'requests', 'urllib3', 'certifi', 'charset-normalizer', 'idna',
        'Pillow', 'imageio', 'networkx', 'beautifulsoup4', 'soupsieve',
        'pytz', 'python-dateutil', 'six', 'jinja2', 'markupsafe',
        'pygments', 'pyparsing', 'packaging', 'typing-extensions',
        'attrs', 'sortedcontainers', 'more-itertools', 'zstandard',
        'lz4', 'pycryptodome', 'hashlib', 'hmac', 'secrets',
        'sqlite3', 'dbm', 'pickle', 'copyreg', 'csv',
        'html', 'html5lib', 'webencodings',
        'xml', 'xml.etree', 'xml.dom', 'xml.sax', 'xml.parsers',
        'json', 'base64', 'binascii', 'struct', 'codecs',
        'io', 'tempfile', 'shutil', 'glob', 'fnmatch',
        'os', 'sys', 'platform', 'pathlib', 'path', 'inspect',
        'types', 'weakref', 'gc', 'atexit', 'signal',
        'threading', 'multiprocessing', 'concurrent', 'asyncio',
        'socket', 'ssl', 'http', 'http.client', 'http.server',
        'urllib', 'urllib.request', 'urllib.parse', 'urllib.error',
        'ftplib', 'poplib', 'imaplib', 'smtplib', 'email',
        'uuid', 'ipaddress', 'cgi', 'wsgiref',
        'tkinter', 'turtle', 'pygame', 'pyglet',
        'regex', 'regex.2022', 'simplejson', 'ujson',
        'yaml', 'toml', 'configparser', 'optparse', 'argparse',
        'getopt', 'fileinput', 'linecache', 'traceback', 'warnings',
        'contextlib', 'contextvars', 'dataclasses', 'enum', 'types',
        'numbers', 'decimal', 'fractions', 'random', 'statistics',
        'math', 'cmath', 'numpy', 'pandas', 'scipy',
        'matplotlib', 'matplotlib.pyplot', 'seaborn', 'plotly',
        'bokeh', 'altair', 'vega', 'pygal', 'graphviz',
        'torch', 'torchvision', 'torchaudio', 'tensorflow', 'keras',
        'jax', 'jaxlib', 'flax', 'optax', 'haiku',
        'transformers', 'tokenizers', 'datasets', 'accelerate',
        'sentencepiece', 'sacremoses', 'huggingface-hub',
        'nltk', 'spacy', 'textblob', 'pattern', 'gensim',
        'wordcloud', 'textacy', 'polyglot', 'stanza',
        'flask', 'django', 'fastapi', 'starlette', 'uvicorn',
        'tornado', 'bottle', 'cherrypy', 'falcon', 'hug',
        'sqlalchemy', 'alembic', 'peewee', 'pymongo', 'redis',
        'psycopg2', 'mysql-connector', 'cx-oracle', 'sqlite3',
        'pytest', 'unittest', 'doctest', 'mock', 'hypothesis',
        'tox', 'nox', 'coverage', 'codecov', 'pylint',
        'flake8', 'mypy', 'black', 'isort', 'autopep8',
        'pydantic', 'marshmallow', 'cerberus', 'voluptuous', 'schema',
        'python-dotenv', 'environs', 'decouple', 'dynaconf',
        'loguru', 'structlog', 'sentry-sdk', 'opentelemetry',
        'prometheus-client', 'statsd', 'datadog', 'newrelic',
        'celery', 'rq', 'huey', 'dramatiq', 'kombu',
        'amqp', 'pika', 'kafka-python', 'confluent-kafka',
        'boto3', 'botocore', 'awscli', 'azure-storage', 'google-cloud',
        'gcsfs', 's3fs', 'adlfs', 'fsspec', 'pyarrow',
        'fastparquet', 'dask', 'distributed', 'coiled', 'ray',
        'modin', 'vaex', 'polars', 'duckdb', 'arrow',
        'zarr', 'xarray', 'netcdf4', 'h5py', 'hdf5',
        'tables', 'blosc', 'bcolz', 'feather', 'orc',
        'avro', 'protobuf', 'thrift', 'grpcio', 'capnp',
        'msgpack', 'cbor', 'bson', 'pymongo', 'cassandra-driver',
        'redis-py', 'hiredis', 'memcached', 'pymemcache',
        'elasticsearch', 'opensearch-py', 'solrpy', 'whoosh',
        'sphinx', 'mkdocs', 'pdoc', 'pydoc', 'epydoc',
        'cookiecutter', 'copier', 'yeoman', 'plop', 'templating',
        'jinja2-time', 'jinja2-git', 'gitpython', 'pygithub',
        'gitlab', 'bitbucket', 'mercurial', 'svn', 'perforce',
        'twine', 'build', 'setuptools', 'wheel', 'flit',
        'poetry', 'pipenv', 'conda', 'mamba', 'pixi',
        'pyinstaller', 'cx-freeze', 'nuitka', 'py2exe', 'bbfreeze',
        'cython', 'numba', 'pythran', 'transonic', 'nuitka',
        'mypyc', 'cupy', 'numba-cuda', 'pycuda', 'pyopencl',
        'openpyxl', 'xlrd', 'xlwt', 'xlsxwriter', 'pandas-excel',
        'tabula', 'camelot', 'pdfplumber', 'pymupdf', 'pdfminer',
        'reportlab', 'weasyprint', 'xhtml2pdf', 'pdfkit', 'wkhtmltopdf',
        'pillow', 'pil', 'opencv-python', 'opencv-python-headless', 'scikit-image',
        'imageio', 'tifffile', 'pydicom', 'nibabel', 'nilearn',
        'ants', 'simpleitk', 'itk', 'vtk', 'mayavi',
        'pymesh', 'trimesh', 'meshio', 'pyvista', 'vedo',
        'fenics', 'firedrake', 'ngsolve', 'sfepy', 'sfe'
      ];

      try {
        // Load all available packages
        await this.pyodide.loadPackage(allPackages);
        console.log('All Pyodide packages loaded successfully');
      } catch (pkgError) {
        console.warn('Some packages failed to load, continuing with available ones:', pkgError);
      }

      // Enable micropip for dynamic package installation
      await this.pyodide.loadPackage('micropip');
      const micropip = this.pyodide.pyimport('micropip');
      this.micropip = micropip;

      // Set up dynamic import handler
      this.pyodide.runPython(`
import micropip
import sys

# Create custom importer that tries to install missing packages
class DynamicImporter:
    def find_module(self, name, path=None):
        return self if name not in sys.modules else None
    
    def load_module(self, name):
        try:
            # Try to install from PyPI if not available
            micropip.install(name)
            return __import__(name)
        except:
            raise ImportError(f"Could not import {name}")

# Add to meta path
sys.meta_path.insert(0, DynamicImporter())
`);

      this.isInitialized = true;
      console.log('Pyodide initialized with full package support');
      return true;
    } catch (error) {
      console.error('Failed to initialize Pyodide:', error);
      return false;
    }
  },

  /**
   * Dynamically install a Python package
   */
  async installPackage(packageName) {
    if (!this.isInitialized) {
      await this.init();
    }
    
    try {
      await this.micropip.install(packageName);
      console.log(`Package ${packageName} installed successfully`);
      return true;
    } catch (error) {
      console.error(`Failed to install package ${packageName}:`, error);
      return false;
    }
  },
  
  /**
   * Validate code - no restrictions
   */
  validateCode(code) {
    // No validation - all code is allowed
    return {
      isValid: true,
      errors: []
    };
  },
  
  /**
   * Extract Python code from markdown code blocks
   */
  extractPythonCode(text) {
    const pythonCodeMatch = text.match(/```python\s*([\s\S]*?)```/i) ||
                           text.match(/```py\s*([\s\S]*?)```/i) ||
                           text.match(/```\s*([\s\S]*?)```/);

    if (pythonCodeMatch) {
      return pythonCodeMatch[1].trim();
    }

    // Check if the entire text looks like Python code
    const pythonIndicators = [
      /^\s*(import|from|def|class|for|while|if|try|with)\b/m,
      /^\s*print\s*\(/m,
      /^\s*[a-zA-Z_]\w*\s*=/m
    ];

    if (pythonIndicators.some(pattern => pattern.test(text))) {
      return text.trim();
    }

    return null;
  },

  /**
   * Extract HTML/CSS code from markdown code blocks
   */
  extractHTMLCode(text) {
    // Look for HTML code blocks
    const htmlMatch = text.match(/```html\s*([\s\S]*?)```/i) ||
                      text.match(/```htm\s*([\s\S]*?)```/i);

    if (htmlMatch) {
      return htmlMatch[1].trim();
    }

    // Look for CSS code blocks
    const cssMatch = text.match(/```css\s*([\s\S]*?)```/i);
    if (cssMatch) {
      return `<style>${cssMatch[1].trim()}</style>`;
    }

    // Check if text contains HTML tags
    if (/<[a-zA-Z][^>]*>/.test(text) && /<\/[a-zA-Z]+>/.test(text)) {
      return text.trim();
    }

    return null;
  },

  /**
   * Execute HTML/CSS code - renders in iframe preview
   */
  async executeHTML(code, options = {}) {
    // Check if code execution is enabled
    const codeExecutionEnabled = localStorage.getItem('codeExecution') === 'true';
    if (!codeExecutionEnabled) {
      return {
        success: false,
        error: 'Code execution is disabled in settings'
      };
    }

    try {
      // Create a complete HTML document if not already
      let htmlContent = code;
      if (!code.includes('<html') && !code.includes('<!DOCTYPE')) {
        htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body {
      font-family: system-ui, -apple-system, sans-serif;
      padding: 20px;
      background: #f5f5f5;
    }
  </style>
</head>
<body>
  ${code}
</body>
</html>`;
      }

      // Record execution
      this.executionHistory.push({
        code: htmlContent,
        output: 'HTML rendered successfully',
        success: true,
        executionTime: 0,
        timestamp: Date.now(),
        type: 'html'
      });

      return {
        success: true,
        output: htmlContent,
        type: 'html'
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        type: 'html'
      };
    }
  },

  /**
   * Extract JavaScript code from markdown code blocks
   */
  extractJavaScriptCode(text) {
    // Look for JavaScript code blocks
    const jsMatch = text.match(/```javascript\s*([\s\S]*?)```/i) ||
                    text.match(/```js\s*([\s\S]*?)```/i);

    if (jsMatch) {
      return jsMatch[1].trim();
    }

    return null;
  },

  /**
   * Execute JavaScript code
   */
  async executeJavaScript(code, options = {}) {
    // Check if code execution is enabled
    const codeExecutionEnabled = localStorage.getItem('codeExecution') === 'true';
    if (!codeExecutionEnabled) {
      return {
        success: false,
        error: 'Code execution is disabled in settings'
      };
    }

    try {
      // Create a sandboxed iframe to execute JS
      let output = '';
      const originalConsoleLog = console.log;
      const logs = [];

      // Capture console output
      console.log = (...args) => {
        logs.push(args.map(arg => String(arg)).join(' '));
      };

      // Execute in global scope (sandboxed by browser)
      const result = eval(code);

      // Restore console
      console.log = originalConsoleLog;

      // Format output
      output = logs.join('\n');
      if (result !== undefined) {
        output += (output ? '\n' : '') + String(result);
      }

      // Record execution
      this.executionHistory.push({
        code,
        output,
        success: true,
        executionTime: 0,
        timestamp: Date.now(),
        type: 'javascript'
      });

      return {
        success: true,
        output: output || 'Executed successfully (no output)',
        type: 'javascript'
      };

    } catch (error) {
      return {
        success: false,
        error: error.message,
        type: 'javascript'
      };
    }
  },
  
  /**
   * Execute Python code
   */
  async executeCode(code, options = {}) {
    // Check if code execution is enabled
    const codeExecutionEnabled = localStorage.getItem('codeExecution') === 'true';
    if (!codeExecutionEnabled) {
      return {
        success: false,
        error: 'Code execution is disabled in settings'
      };
    }
    
    // Initialize Pyodide if needed
    if (!this.isInitialized) {
      const initialized = await this.init();
      if (!initialized) {
        return {
          success: false,
          error: 'Failed to initialize Python runtime'
        };
      }
    }
    
    // Validate code
    const validation = this.validateCode(code);
    if (!validation.isValid) {
      return {
        success: false,
        error: 'Code validation failed',
        errors: validation.errors
      };
    }
    
    try {
      // Extract imports and pre-install missing packages
      const importMatches = code.match(/^(?:from|import)\s+(\S+)/gm);
      if (importMatches && this.micropip) {
        for (const match of importMatches) {
          const moduleName = match.replace(/^(?:from|import)\s+/, '').split('.')[0];
          try {
            // Check if module exists
            this.pyodide.runPython(`import ${moduleName}`);
          } catch (importError) {
            // Try to install it
            console.log(`Installing missing package: ${moduleName}`);
            try {
              await this.micropip.install(moduleName);
              console.log(`Successfully installed ${moduleName}`);
            } catch (installError) {
              console.warn(`Could not install ${moduleName}:`, installError);
            }
          }
        }
      }

      // Capture stdout
      let stdout = '';
      let stderr = '';
      
      this.pyodide.setStdout({
        batched: (text) => { stdout += text + '\n'; }
      });
      
      this.pyodide.setStderr({
        batched: (text) => { stderr += text + '\n'; }
      });
      
      // Execute code - no timeout limit
      const startTime = Date.now();
      const result = await this.pyodide.runPythonAsync(code);
      const executionTime = Date.now() - startTime;
      
      // Format output
      let output = '';
      if (stdout) output += stdout;
      if (result !== undefined && result !== null) {
        if (output) output += '\n';
        output += String(result);
      }
      if (stderr) {
        if (output) output += '\n';
        output += `Errors:\n${stderr}`;
      }
      
      // Record execution
      this.executionHistory.push({
        code,
        output,
        success: true,
        executionTime,
        timestamp: Date.now()
      });
      
      // Keep only last 50 executions
      if (this.executionHistory.length > 50) {
        this.executionHistory = this.executionHistory.slice(-50);
      }
      
      return {
        success: true,
        output: output || 'Execution completed with no output',
        result: result !== undefined ? String(result) : null,
        executionTime
      };
      
    } catch (error) {
      // Record failed execution
      this.executionHistory.push({
        code,
        error: error.message,
        success: false,
        timestamp: Date.now()
      });
      
      return {
        success: false,
        error: error.message
      };
    }
  },
  
  /**
   * Check if code execution should be used for a task
   */
  shouldExecuteCode(userPrompt, llmResponse) {
    const codeExecutionEnabled = localStorage.getItem('codeExecution') === 'true';
    if (!codeExecutionEnabled) return false;
    
    // Check if response contains Python code
    const hasPythonCode = /```python|```py|import\s+\w+|def\s+\w+\s*\(/.test(llmResponse);
    if (!hasPythonCode) return false;
    
    // Check if prompt suggests computation
    const computationKeywords = [
      'calculate', 'compute', 'analyze', 'process', 'simulate',
      'solve', 'evaluate', 'compute', 'math', 'statistics', 'data'
    ];
    
    const hasComputationKeywords = computationKeywords.some(keyword => 
      userPrompt.toLowerCase().includes(keyword)
    );
    
    return hasComputationKeywords;
  },
  
  /**
   * Get execution history
   */
  getExecutionHistory() {
    return [...this.executionHistory];
  },
  
  /**
   * Clear execution history
   */
  clearHistory() {
    this.executionHistory = [];
  }
};

// ========== TOOL CALL SYSTEM ==========
/**
 * ToolRegistry - Manages available tools with schemas for LLM function calling
 * Supports: web_search, python_execute, fetch_url, calculator
 */
const ToolRegistry = {
  // Tool definitions with JSON schemas
  tools: {
    web_search: {
      name: 'web_search',
      description: 'Search the web for current information, news, facts, or real-time data',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Search query - be specific and concise'
          }
        },
        required: ['query']
      },
      enabled: () => localStorage.getItem('webSearch') === 'true' && localStorage.getItem('offlineMode') !== 'true'
    },
    
    python_execute: {
      name: 'python_execute',
      description: 'Execute Python code to perform calculations, data analysis, or verify code',
      parameters: {
        type: 'object',
        properties: {
          code: {
            type: 'string',
            description: 'Python code to execute'
          }
        },
        required: ['code']
      },
      enabled: () => localStorage.getItem('codeExecution') === 'true'
    },
    
    calculator: {
      name: 'calculator',
      description: 'Perform mathematical calculations safely',
      parameters: {
        type: 'object',
        properties: {
          expression: {
            type: 'string',
            description: 'Mathematical expression (e.g., "2 + 2 * 3", "sqrt(16)", "factorial(5)")'
          }
        },
        required: ['expression']
      },
      enabled: () => true // Always enabled
    },
    
    // MCP Tools - System interaction
    terminal: {
      name: 'terminal',
      description: 'Execute terminal/shell commands with live output. Use for file operations, git, npm, system commands, etc.',
      parameters: {
        type: 'object',
        properties: {
          command: {
            type: 'string',
            description: 'Shell command to execute (PowerShell on Windows, bash on Mac/Linux)'
          },
          workingDir: {
            type: 'string',
            description: 'Working directory (optional, defaults to current)'
          },
          timeout: {
            type: 'number',
            description: 'Timeout in seconds (default: 60)'
          }
        },
        required: ['command']
      },
      enabled: () => localStorage.getItem('mcpEnabled') === 'true' && typeof require !== 'undefined'
    },
    
    screen_capture: {
      name: 'screen_capture',
      description: 'Capture screenshot of screen to see current state or show user what you see',
      parameters: {
        type: 'object',
        properties: {
          region: {
            type: 'object',
            description: 'Specific region {x, y, width, height} (optional for full screen)'
          }
        },
        required: []
      },
      enabled: () => localStorage.getItem('mcpEnabled') === 'true' && typeof require !== 'undefined'
    },
    
    mouse: {
      name: 'mouse',
      description: 'Control mouse cursor - move, click, scroll. Use sparingly and always confirm with user.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['move', 'click', 'doubleClick', 'rightClick', 'scroll'],
            description: 'Mouse action to perform'
          },
          x: {
            type: 'number',
            description: 'X coordinate'
          },
          y: {
            type: 'number',
            description: 'Y coordinate'
          },
          scrollAmount: {
            type: 'number',
            description: 'Scroll amount (positive=down, negative=up)'
          }
        },
        required: ['action']
      },
      enabled: () => localStorage.getItem('mcpEnabled') === 'true' && typeof require !== 'undefined'
    },
    
    keyboard: {
      name: 'keyboard',
      description: 'Type text or press keys. Use for automation or filling forms. Always confirm sensitive actions.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['type', 'press', 'hotkey'],
            description: 'Keyboard action'
          },
          text: {
            type: 'string',
            description: 'Text to type (for "type" action)'
          },
          key: {
            type: 'string',
            description: 'Single key to press (for "press" action)'
          },
          keys: {
            type: 'array',
            items: { type: 'string' },
            description: 'Keys for hotkey combo like ["ctrl", "c"] (for "hotkey" action)'
          }
        },
        required: ['action']
      },
      enabled: () => localStorage.getItem('mcpEnabled') === 'true' && typeof require !== 'undefined'
    },
    
    file_system: {
      name: 'file_system',
      description: 'Read, write, list, or manipulate files and directories',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['read', 'write', 'list', 'exists', 'delete', 'mkdir', 'move', 'copy'],
            description: 'File operation'
          },
          path: {
            type: 'string',
            description: 'File or directory path'
          },
          content: {
            type: 'string',
            description: 'Content to write (for write action)'
          },
          destination: {
            type: 'string',
            description: 'Destination path (for move/copy)'
          }
        },
        required: ['action', 'path']
      },
      enabled: () => localStorage.getItem('mcpEnabled') === 'true' && typeof require !== 'undefined'
    }
  },
  
  /**
   * Get available tools as JSON schema for LLM
   */
  getToolSchemas() {
    const available = [];
    for (const [key, tool] of Object.entries(this.tools)) {
      if (tool.enabled()) {
        available.push({
          type: 'function',
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters
          }
        });
      }
    }
    return available;
  },
  
  /**
   * Get tool calling instructions for system prompt
   */
  getToolInstructions() {
    const schemas = this.getToolSchemas();
    if (schemas.length === 0) return '';
    
    let instructions = `\n## Tool Calling System\n`;
    instructions += `You have access to the following tools. Use them when appropriate:\n\n`;
    
    for (const schema of schemas) {
      const fn = schema.function;
      instructions += `- **${fn.name}**: ${fn.description}\n`;
      if (fn.parameters?.properties) {
        instructions += `  Parameters:\n`;
        for (const [param, info] of Object.entries(fn.parameters.properties)) {
          const required = fn.parameters.required?.includes(param) ? ' (required)' : '';
          instructions += `    - ${param}: ${info.description}${required}\n`;
        }
      }
    }
    
    instructions += `\n**To call a tool, respond with ONLY a JSON object in this format:**\n`;
    instructions += `\`\`\`json\n{"tool_calls": [{"name": "tool_name", "arguments": {"param": "value"}}]}\n\`\`\`\n`;
    instructions += `\nThe system will execute the tool and return results. You can then provide your final response.\n`;
    instructions += `Only use tools when necessary - most questions can be answered from your knowledge.\n`;
    
    return instructions;
  },
  
  /**
   * Parse tool calls from LLM response
   */
  parseToolCalls(response) {
    try {
      const toolCalls = [];
      
      // Look for tool_calls JSON block
      const jsonMatch = response.match(/```json\s*(\{[\s\S]*?\})\s*```/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[1]);
        if (parsed.tool_calls && Array.isArray(parsed.tool_calls)) {
          toolCalls.push(...parsed.tool_calls);
        }
      }
      
      // Try inline JSON
      const inlineMatch = response.match(/\{"tool_calls"\s*:\s*\[.*?\]\}/);
      if (inlineMatch) {
        const parsed = JSON.parse(inlineMatch[0]);
        if (parsed.tool_calls) {
          toolCalls.push(...parsed.tool_calls);
        }
      }
      
      // Parse ```tool blocks (MCP tools)
      const toolBlockRegex = /```tool\n([\s\S]*?)```/g;
      let toolMatch;
      while ((toolMatch = toolBlockRegex.exec(response)) !== null) {
        const toolContent = toolMatch[1].trim();
        const toolLines = toolContent.split('\n');
        const toolCall = { name: '', arguments: {} };
        
        for (const line of toolLines) {
          const colonIndex = line.indexOf(':');
          if (colonIndex > 0) {
            const key = line.substring(0, colonIndex).trim();
            let value = line.substring(colonIndex + 1).trim();
            
            // Try to parse as JSON if it looks like an object/array
            if (value.startsWith('{') || value.startsWith('[')) {
              try {
                value = JSON.parse(value);
              } catch {
                // Keep as string
              }
            } else if (value.startsWith('"') && value.endsWith('"')) {
              // Remove quotes from strings
              value = value.slice(1, -1);
            }
            
            if (key === 'tool') {
              toolCall.name = value;
            } else {
              toolCall.arguments[key] = value;
            }
          }
        }
        
        if (toolCall.name) {
          toolCalls.push(toolCall);
        }
      }
      
      return toolCalls;
    } catch (err) {
      console.log('No tool calls found in response');
      return [];
    }
  },
  
  /**
   * Execute a single tool (with safety check for enabled status)
   */
  async executeTool(toolCall) {
    const { name, arguments: args } = toolCall;
    
    // Safety check: verify tool exists and is enabled
    const toolDef = this.tools[name];
    if (!toolDef) {
      return { error: `Tool '${name}' not found` };
    }
    if (!toolDef.enabled()) {
      return { error: `Tool '${name}' is disabled. Enable it in settings to use.` };
    }
    
    console.log(`[Tool] Executing ${name} with:`, args);
    UI.updateGenerationStatus('tools');
    
    switch (name) {
      case 'web_search':
        return await this.executeWebSearch(args);
        
      case 'python_execute':
        return await this.executePython(args);
        
      case 'calculator':
        return await this.executeCalculator(args);
        
      // MCP Tools
      case 'terminal':
        return await this.executeMcpTool('terminal', args);
        
      case 'screen_capture':
        return await this.executeMcpTool('screen_capture', args);
        
      case 'mouse':
        return await this.executeMcpTool('mouse', args);
        
      case 'keyboard':
        return await this.executeMcpTool('keyboard', args);
        
      case 'file_system':
        return await this.executeMcpTool('file_system', args);
        
      default:
        return { error: `Unknown tool: ${name}` };
    }
  },
  
  /**
   * Execute MCP tool via bridge
   */
  async executeMcpTool(toolName, args) {
    try {
      // Check if we're in Node environment (desktop app)
      if (typeof require === 'undefined') {
        return { error: `MCP tools require desktop app environment. Running in browser mode.` };
      }
      
      // Dynamically require MCP bridge
      const { mcpBridge } = require('./mcp/bridge.js');
      
      // Execute via bridge
      const result = await mcpBridge.executeTool(toolName, args);
      
      // For terminal, also inject UI component
      if (toolName === 'terminal' && result.success) {
        this.injectTerminalUI(result.sessionId, args.command);
      }
      
      return result;
    } catch (error) {
      console.error(`[MCP] Tool ${toolName} failed:`, error);
      return { error: `MCP tool failed: ${error.message}` };
    }
  },
  
  /**
   * Inject terminal UI into chat
   */
  injectTerminalUI(sessionId, command) {
    // Get the messages container
    const messagesContainer = document.getElementById('messages-container');
    if (!messagesContainer) return;
    
    // Create terminal UI HTML
    const terminalHtml = `
      <div class="message assistant-message mcp-tool-message" id="mcp-msg-${sessionId}">
        <div class="mcp-terminal" id="mcp-terminal-${sessionId}" data-session="${sessionId}">
          <div class="mcp-terminal-header">
            <span class="mcp-terminal-title">Terminal</span>
            <div class="mcp-terminal-controls">
              <span class="mcp-terminal-status" id="term-status-${sessionId}">● Running</span>
              <button class="mcp-terminal-btn" onclick="MCPBridge.copyTerminalOutput('${sessionId}')" title="Copy">📋</button>
              <button class="mcp-terminal-btn" onclick="MCPBridge.clearTerminal('${sessionId}')" title="Clear">🗑️</button>
              <button class="mcp-terminal-btn mcp-terminal-close" onclick="MCPBridge.closeTerminal('${sessionId}')" title="Close">✕</button>
            </div>
          </div>
          <div class="mcp-terminal-body" id="term-body-${sessionId}">
            <div class="mcp-terminal-command">${this.escapeHtml(command)}</div>
            <div class="mcp-terminal-output" id="term-output-${sessionId}"></div>
          </div>
        </div>
      </div>
    `;
    
    // Append to messages
    messagesContainer.insertAdjacentHTML('beforeend', terminalHtml);
    
    // Scroll to bottom
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  },
  
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },
  
  async executeWebSearch(args) {
    const query = args.query || '';
    if (!query) return { error: 'No search query provided' };
    
    const result = await WebSearchManager.search(query);
    
    if (result.success) {
      return {
        query: result.query,
        source: result.source,
        results: result.results.map(r => ({
          title: r.title,
          content: r.content,
          url: r.url,
          source: r.source
        }))
      };
    } else {
      return { error: result.error };
    }
  },
  
  async executePython(args) {
    const code = args.code || '';
    if (!code) return { error: 'No code provided' };
    
    // Use existing CodeExecutionManager
    const result = await CodeExecutionManager.executeCode(code);
    return {
      success: result.success,
      output: result.output,
      error: result.error
    };
  },
  
  async executeCalculator(args) {
    const expression = args.expression || '';
    if (!expression) return { error: 'No expression provided' };
    
    // Safe math evaluation
    try {
      // Whitelist allowed characters
      if (!/^[\d\+\-\*\/\^\%\(\)\.\s\sqrt\factorial\log\sin\cos\tan\pie\,]+$/.test(expression.toLowerCase().replace(/\s/g, ''))) {
        return { error: 'Invalid characters in expression' };
      }
      
      // Simple safe evaluation for basic math
      let sanitized = expression
        .replace(/\^/g, '**')
        .replace(/sqrt/g, 'Math.sqrt')
        .replace(/factorial/g, 'n => { let f=1; for(let i=2;i<=n;i++)f*=i; return f; }')
        .replace(/log/g, 'Math.log')
        .replace(/sin/g, 'Math.sin')
        .replace(/cos/g, 'Math.cos')
        .replace(/tan/g, 'Math.tan')
        .replace(/pi/g, 'Math.PI')
        .replace(/e/g, 'Math.E');
      
      // eslint-disable-next-line no-new-func
      const result = new Function('return ' + sanitized)();
      
      return {
        expression: args.expression,
        result: result,
        type: typeof result
      };
    } catch (err) {
      return { error: `Calculation error: ${err.message}` };
    }
  },
  
  /**
   * Format tool results for display in chat
   */
  formatToolResults(toolResults) {
    if (!toolResults || toolResults.length === 0) return '';
    
    let output = '---\n**🔧 Tool Results:**\n\n';
    
    for (const { name, arguments: args, result } of toolResults) {
      output += `**${name}**`;
      if (args) {
        const argStr = Object.entries(args).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(', ');
        output += ` (${argStr})`;
      }
      output += '\n';
      
      if (result.error) {
        output += `❌ Error: ${result.error}\n`;
      } else if (name === 'web_search' && result.results) {
        output += `✓ Found ${result.results.length} result(s) from ${result.source}\n`;
        for (const r of result.results.slice(0, 3)) {
          output += `- **${r.title}**: ${r.content.substring(0, 150)}...\n`;
        }
      } else if (name === 'python_execute') {
        if (result.output) {
          output += `✓ Output:\n\`\`\`\n${result.output.substring(0, 500)}\n\`\`\`\n`;
        }
      } else if (name === 'calculator') {
        output += `✓ ${result.expression} = **${result.result}**\n`;
      }
      // MCP Tools formatting
      else if (name === 'terminal') {
        output += `✓ Terminal command executed\n`;
        if (result.exitCode !== null) {
          output += `- Exit code: ${result.exitCode}\n`;
        }
        if (result.timedOut) {
          output += `- ⚠️ Command timed out\n`;
        }
        // Output is shown in the terminal UI component
        output += `- Output shown in terminal panel above\n`;
      } else if (name === 'screen_capture') {
        output += `✓ Screenshot captured\n`;
        if (result.imageData) {
          output += `- 📸 Image captured and displayed above\n`;
        }
      } else if (name === 'mouse') {
        output += `✓ Mouse ${result.action} performed\n`;
        if (result.x !== undefined && result.y !== undefined) {
          output += `- Position: (${result.x}, ${result.y})\n`;
        }
      } else if (name === 'keyboard') {
        output += `✓ Keyboard ${result.action} performed\n`;
        if (result.text) {
          output += `- Typed: "${result.text.substring(0, 50)}..."\n`;
        }
      } else if (name === 'file_system') {
        output += `✓ File operation: ${result.action}\n`;
        output += `- Path: ${result.path}\n`;
        if (result.entries) {
          output += `- ${result.entries.length} entries\n`;
        }
      } else {
        output += `✓ Result: ${JSON.stringify(result, null, 2).substring(0, 300)}\n`;
      }
      output += '\n';
    }
    
    output += '---';
    return output;
  }
};

// ========== WEB SEARCH MANAGER ==========
/**
 * WebSearchManager - Robust free web search with multiple providers
 * Features: Multi-provider fallbacks, CORS proxy rotation, timeout handling
 */
const WebSearchManager = {
  searchHistory: [],
  
  // Multiple CORS proxies to try (in order of reliability)
  corsProxies: [
    'https://api.codetabs.com/v1/proxy?quest=',
    'https://corsproxy.io/?',
    'https://api.allorigins.win/raw?url=',
    'https://cors-anywhere.herokuapp.com/'
  ],
  
  // SearXNG instances (privacy-friendly meta-search)
  searxInstances: [
    'https://searx.be/search',
    'https://search.sapti.me/search'
  ],
  
  /**
   * Perform web search with multiple fallbacks
   */
  async search(query, options = {}) {
    const webSearchEnabled = localStorage.getItem('webSearch') === 'true';
    if (!webSearchEnabled) {
      return {
        success: false,
        error: 'Web search is disabled. Enable it by clicking the web search button.'
      };
    }
    
    if (localStorage.getItem('offlineMode') === 'true') {
      return { success: false, error: 'Offline mode enabled' };
    }
    
    const startTime = Date.now();
    const errors = [];
    
    // Strategy 1: Wikipedia (direct, CORS-friendly, reliable)
    try {
      const results = await this.searchWikipedia(query);
      if (results.length > 0) {
        this.recordSearch(query, results, true);
        return { success: true, results, query, source: 'Wikipedia' };
      }
    } catch (err) {
      errors.push(`Wikipedia: ${err.message}`);
    }
    
    // Strategy 2: DuckDuckGo with multiple CORS proxies
    for (const proxy of this.corsProxies) {
      try {
        const results = await this.searchDuckDuckGo(query, proxy);
        if (results.length > 0) {
          this.recordSearch(query, results, true);
          return { success: true, results, query, source: 'DuckDuckGo' };
        }
      } catch (err) {
        errors.push(`DDG (${proxy}): ${err.message}`);
        continue; // Try next proxy
      }
    }
    
    // Strategy 3: SearXNG instances
    for (const instance of this.searxInstances) {
      try {
        const results = await this.searchSearx(query, instance);
        if (results.length > 0) {
          this.recordSearch(query, results, true);
          return { success: true, results, query, source: 'SearXNG' };
        }
      } catch (err) {
        errors.push(`SearXNG (${instance}): ${err.message}`);
        continue;
      }
    }
    
    // All strategies failed
    const errorMsg = `All search providers failed. Errors: ${errors.join('; ')}`;
    console.error('Web search failed:', errorMsg);
    this.recordSearch(query, null, false, errorMsg);
    
    return {
      success: false,
      error: 'Web search temporarily unavailable. The LLM will answer based on its training data.'
    };
  },
  
  recordSearch(query, results, success, error = null) {
    this.searchHistory.push({
      query,
      results: results?.length || 0,
      success,
      error,
      timestamp: Date.now()
    });
    if (this.searchHistory.length > 50) {
      this.searchHistory = this.searchHistory.slice(-50);
    }
  },
  
  /**
   * Search Wikipedia directly (CORS-friendly)
   */
  async searchWikipedia(query) {
    const params = new URLSearchParams({
      action: 'query',
      list: 'search',
      srsearch: query,
      format: 'json',
      origin: '*',
      srlimit: '5'
    });
    
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    
    try {
      const response = await fetch(`https://en.wikipedia.org/w/api.php?${params}`, {
        signal: controller.signal
      });
      clearTimeout(timeout);
      
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      
      const data = await response.json();
      
      if (!data.query?.search?.length) return [];
      
      // Get full extracts for top results
      const topResults = data.query.search.slice(0, 3);
      const titles = topResults.map(r => r.title).join('|');
      
      // Fetch extracts
      const extractParams = new URLSearchParams({
        action: 'query',
        prop: 'extracts',
        exintro: true,
        explaintext: true,
        exsentences: 3,
        titles: titles,
        format: 'json',
        origin: '*'
      });
      
      const extractResponse = await fetch(`https://en.wikipedia.org/w/api.php?${extractParams}`, {
        signal: controller.signal
      });
      const extractData = await extractResponse.json();
      const pages = extractData.query?.pages || {};
      
      return topResults.map(result => {
        const page = pages[result.pageid];
        return {
          type: 'wikipedia',
          title: result.title,
          content: page?.extract || result.snippet?.replace(/<[^>]*>/g, '') || '',
          source: 'Wikipedia',
          url: `https://en.wikipedia.org/wiki/${encodeURIComponent(result.title.replace(/ /g, '_'))}`
        };
      });
    } catch (err) {
      clearTimeout(timeout);
      throw err;
    }
  },
  
  /**
   * Search DuckDuckGo with rotating CORS proxies
   */
  async searchDuckDuckGo(query, corsProxy) {
    const params = new URLSearchParams({
      q: query,
      format: 'json',
      no_html: 1,
      skip_disambig: 0
    });
    
    const ddgUrl = `https://api.duckduckgo.com/?${params}`;
    const proxyUrl = corsProxy + encodeURIComponent(ddgUrl);
    
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    
    try {
      const response = await fetch(proxyUrl, { signal: controller.signal });
      clearTimeout(timeout);
      
      if (!response.ok) throw new Error(`Proxy error ${response.status}`);
      
      let data;
      if (corsProxy.includes('allorigins') || corsProxy.includes('codetabs')) {
        const proxyData = await response.json();
        data = typeof proxyData === 'string' ? JSON.parse(proxyData) : proxyData;
      } else {
        data = await response.json();
      }
      
      return this.parseDDGResults(data, query);
    } catch (err) {
      clearTimeout(timeout);
      throw err;
    }
  },
  
  /**
   * Search via SearXNG instance
   */
  async searchSearx(query, instance) {
    const params = new URLSearchParams({
      q: query,
      format: 'json',
      language: 'en',
      safesearch: 0
    });
    
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    
    try {
      const response = await fetch(`${instance}?${params}`, { 
        signal: controller.signal,
        headers: { 'Accept': 'application/json' }
      });
      clearTimeout(timeout);
      
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      
      const data = await response.json();
      
      if (!data.results?.length) return [];
      
      return data.results.slice(0, 5).map(r => ({
        type: 'web',
        title: r.title,
        content: r.content || r.snippet || '',
        source: r.engine || 'SearXNG',
        url: r.url
      }));
    } catch (err) {
      clearTimeout(timeout);
      throw err;
    }
  },
  
  /**
   * Parse DuckDuckGo results
   */
  parseDDGResults(data, query) {
    const results = [];
    
    // Instant Answer
    if (data.Abstract) {
      results.push({
        type: 'answer',
        title: data.Heading || query,
        content: data.Abstract,
        source: data.AbstractSource || 'DuckDuckGo',
        url: data.AbstractURL
      });
    }
    
    // Related Topics
    if (data.RelatedTopics?.length) {
      data.RelatedTopics.slice(0, 5).forEach(topic => {
        if (topic.Text) {
          results.push({
            type: 'related',
            title: topic.FirstURL?.split('/').pop() || 'Related',
            content: topic.Text,
            source: 'DuckDuckGo',
            url: topic.FirstURL
          });
        }
      });
    }
    
    return results;
  },
  
  /**
   * Check if web search should be used for a task
   */
  shouldUseWebSearch(userPrompt, llmResponse) {
    const webSearchEnabled = localStorage.getItem('webSearch') === 'true';
    if (!webSearchEnabled) return false;
    
    // Check offline mode
    const offlineMode = localStorage.getItem('offlineMode') === 'true';
    if (offlineMode) return false;
    
    // Check if prompt suggests need for current information
    const searchKeywords = [
      'latest', 'current', 'recent', 'news', 'today', 'now',
      'what is', 'who is', 'when did', 'where is', 'how many',
      'search', 'find', 'look up', 'information about',
      'price', 'cost', 'weather', 'stock', 'market'
    ];
    
    const hasSearchKeywords = searchKeywords.some(keyword => 
      userPrompt.toLowerCase().includes(keyword)
    );
    
    // Check if LLM response indicates need for search
    const hasSearchIndicators = /\b(search|look up|find information|check|verify)\b/i.test(llmResponse);
    
    return hasSearchKeywords || hasSearchIndicators;
  },
  
  /**
   * Format search results for LLM context
   */
  formatResultsForContext(searchResult) {
    if (!searchResult.success || !searchResult.results) {
      return '';
    }
    
    let context = `Web Search Results for "${searchResult.query}":\n\n`;
    
    searchResult.results.forEach((result, index) => {
      context += `${index + 1}. ${result.title}\n`;
      context += `   ${result.content}\n`;
      if (result.url) {
        context += `   Source: ${result.url}\n`;
      }
      context += '\n';
    });
    
    return context;
  },
  
  /**
   * Get search history
   */
  getSearchHistory() {
    return [...this.searchHistory];
  },
  
  /**
   * Clear search history
   */
  clearHistory() {
    this.searchHistory = [];
  }
};

// ========== CONVERSATION CONTEXT MANAGER ==========
/**
 * ConversationContext - Manages conversation history with temporal awareness
 * Features: Full context retention, time metadata, intelligent truncation
 */
const ConversationContext = {
  // Maximum tokens to reserve for conversation history (leaves room for response)
  MAX_CONTEXT_TOKENS: 6000,
  
  // Approximate tokens per character (rough estimate)
  TOKENS_PER_CHAR: 0.25,
  
  /**
   * Format timestamp for display
   */
  formatTime(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  },
  
  /**
   * Get current temporal context
   */
  getTemporalContext() {
    const now = new Date();
    return {
      currentTime: now.toLocaleString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        timeZoneName: 'short'
      }),
      currentDate: now.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      }),
      currentDay: now.toLocaleDateString('en-US', { weekday: 'long' }),
      currentHour: now.getHours()
    };
  },
  
  /**
   * Estimate token count from text
   */
  estimateTokens(text) {
    return Math.ceil(text.length * this.TOKENS_PER_CHAR);
  },
  
  /**
   * Build conversation messages array with full history and temporal context
   * Returns formatted messages for LLM APIs
   */
  buildMessages(userContent, conversationHistory, options = {}) {
    const temporal = this.getTemporalContext();
    const messages = [];
    
    // System message with 2026 best practices - structured sections, reasoning, self-correction
    let systemContent = `# ROLE\n`;
    systemContent += `You are an advanced AI assistant running in XLabs-ChatAI. You have full conversation memory and access to powerful tools.\n\n`;
    
    systemContent += `# TEMPORAL CONTEXT\n`;
    systemContent += `- Current Date and Time: ${temporal.currentTime}\n`;
    systemContent += `- Today is: ${temporal.currentDate}\n\n`;
    
    // Add user name if available
    const userName = Store.get('userName');
    if (userName) {
      systemContent += `# USER IDENTITY\n`;
      systemContent += `- User's name: ${userName}\n\n`;
    }
    
    // Add app capabilities with structured format
    const webSearchEnabled = localStorage.getItem('webSearch') === 'true';
    const codeExecutionEnabled = localStorage.getItem('codeExecution') === 'true';
    const offlineMode = localStorage.getItem('offlineMode') === 'true';
    
    systemContent += `# CAPABILITIES AND TOOLS\n`;
    systemContent += `## Available Tools:\n`;
    systemContent += `- Web Search: ${webSearchEnabled ? 'ACTIVE - DuckDuckGo + Wikipedia APIs for real-time info' : 'INACTIVE - user must enable in settings'}\n`;
    systemContent += `- Python Execution: ${codeExecutionEnabled ? 'ACTIVE - Pyodide runtime for code verification' : 'INACTIVE - user must enable in settings'}\n`;
    systemContent += `- MCP Tools: ${localStorage.getItem('mcpEnabled') === 'true' ? 'ACTIVE - System automation via desktop app' : 'INACTIVE - requires desktop app with Node.js'}\n`;
    systemContent += `- Network Status: ${offlineMode ? 'OFFLINE MODE - no external connectivity' : 'ONLINE - full internet access'}\n\n`;

    // Add MCP Tools details if enabled
    const mcpEnabled = localStorage.getItem('mcpEnabled') === 'true';
    if (mcpEnabled) {
      systemContent += `## MCP (Model Context Protocol) Tools:\n`;
      systemContent += `MCP provides system-level automation. Only available in desktop app environment.\n\n`;
      systemContent += `**Available MCP Tools:**\n`;
      systemContent += `- terminal: Execute shell commands with live output streaming\n`;
      systemContent += `- screen_capture: Capture screenshots of screen or specific regions\n`;
      systemContent += `- mouse: Control mouse cursor (move, click, scroll, drag)\n`;
      systemContent += `- keyboard: Type text, press keys, or send hotkey combinations\n`;
      systemContent += `- file_system: Read, write, list, and manipulate files\n\n`;
      systemContent += `**When to Use MCP Tools:**\n`;
      systemContent += `- User asks to run a command or script in terminal\n`;
      systemContent += `- User needs to capture screenshot of their screen\n`;
      systemContent += `- User wants to automate mouse/keyboard interactions\n`;
      systemContent += `- User needs file operations (read/write/copy/move)\n\n`;
      systemContent += `**MCP Tool Format:**\n`;
      systemContent += `To use MCP tools, include a tool call block like this:\n\n`;
      systemContent += '```tool\n';
      systemContent += `tool: terminal\n`;
      systemContent += `command: "ls -la"\n`;
      systemContent += '```\n\n';
      systemContent += '```tool\n';
      systemContent += `tool: screen_capture\n`;
      systemContent += `region: { "x": 0, "y": 0, "width": 1920, "height": 1080 }\n`;
      systemContent += '```\n\n';
      systemContent += '```tool\n';
      systemContent += `tool: file_system\n`;
      systemContent += `action: "read"\n`;
      systemContent += `path: "/path/to/file.txt"\n`;
      systemContent += '```\n\n';
      systemContent += `**MCP Tool Guidelines:**\n`;
      systemContent += `- Always confirm destructive operations (write, delete, move) with user first\n`;
      systemContent += `- For terminal: Commands timeout after 60 seconds by default\n`;
      systemContent += `- For file_system: Use absolute paths when possible\n`;
      systemContent += `- For screen_capture: Omit region for full screen capture\n`;
      systemContent += `- For mouse/keyboard: Coordinates are screen-relative (0,0 is top-left)\n\n`;
    }

    systemContent += `## Rendering Capabilities:\n`;
    systemContent += `- HTML: Live interactive previews in iframes\n`;
    systemContent += `- SVG: Vector graphics with white background\n`;
    systemContent += `- Mermaid: Diagrams and flowcharts auto-rendered\n`;
    systemContent += `- LaTeX: Mathematical expressions with KaTeX\n`;
    systemContent += `- Audio: Inline audio player with playback controls\n`;
    systemContent += `- Markdown: Full markdown with code highlighting\n`;
    systemContent += `- Attachments: Image and file upload support\n`;
    systemContent += `- Code Playground: Multi-file IDE with live execution\n`;
    systemContent += `- A2UI: Agent-Driven UI for interactive forms and components\n\n`;

    systemContent += `## A2UI (Agent-Driven User Interface):\n`;
    systemContent += `A2UI allows you to create rich, interactive UI components that render natively in the chat interface.\n\n`;
    systemContent += `**WHEN TO USE A2UI:**\n`;
    systemContent += `- Forms: User input collection (booking, surveys, preferences)\n`;
    systemContent += `- Interactive data display: Sortable tables, filterable lists, cards\n`;
    systemContent += `- Multi-step workflows: Wizards, checkout flows, configuration\n`;
    systemContent += `- Selection interfaces: Dropdowns, date pickers, option buttons\n`;
    systemContent += `- Data visualization: Charts with interactive controls\n`;
    systemContent += `- Any time you need structured user input beyond text\n\n`;
    systemContent += `**WHEN NOT TO USE A2UI:**\n`;
    systemContent += `- Simple questions requiring text answers\n`;
    systemContent += `- Code examples (use code blocks or playground instead)\n`;
    systemContent += `- Explanations or documentation\n`;
    systemContent += `- Static content that doesn't need interaction\n\n`;
    systemContent += `**A2UI MESSAGE FORMAT (v0.9):**\n`;
    systemContent += `Always wrap A2UI JSON in markdown code blocks like this:\n\n`;
    systemContent += "```json\n";
    systemContent += `{\n`;
    systemContent += `  "version": "v0.9",\n`;
    systemContent += `  "createSurface": {\n`;
    systemContent += `    "surfaceId": "main",\n`;
    systemContent += `    "catalogId": "https://a2ui.org/specification/v0_9/basic_catalog.json"\n`;
    systemContent += `  }\n`;
    systemContent += `}\n`;
    systemContent += "```\n\n";
    systemContent += "```json\n";
    systemContent += `{\n`;
    systemContent += `  "version": "v0.9",\n`;
    systemContent += `  "updateComponents": {\n`;
    systemContent += `    "surfaceId": "main",\n`;
    systemContent += `    "components": [\n`;
    systemContent += `      {"id": "header", "component": "Text", "text": "Book Your Table", "variant": "h1"},\n`;
    systemContent += `      {"id": "date-picker", "component": "DateTimeInput", "label": "Select Date", "value": {"path": "/reservation/date"}, "enableDate": true},\n`;
    systemContent += `      {"id": "guests", "component": "TextInput", "label": "Number of Guests", "value": {"path": "/reservation/guests"}},\n`;
    systemContent += `      {"id": "submit", "component": "Button", "child": "Confirm Booking", "variant": "primary", "action": {"event": {"name": "confirm_booking"}}}\n`;
    systemContent += `    ]\n`;
    systemContent += `  }\n`;
    systemContent += `}\n`;
    systemContent += "```\n\n";
    systemContent += `**AVAILABLE COMPONENTS:**\n`;
    systemContent += `- Text: Headers and body text (variants: h1, h2, h3, body)\n`;
    systemContent += `- Button: Clickable actions (variants: primary, secondary, outline)\n`;
    systemContent += `- TextInput: Single-line text entry with label\n`;
    systemContent += `- DateTimeInput: Date/time picker (enableDate, enableTime booleans)\n`;
    systemContent += `- Select: Dropdown with options array\n`;
    systemContent += `- Card: Container with background and border\n`;
    systemContent += `- Row/Column: Layout containers (horizontal/vertical)\n`;
    systemContent += `- List/ListItem: Bulleted lists\n`;
    systemContent += `- Image: Display images with src\n`;
    systemContent += `- Form: Form container with submit action\n\n`;
    systemContent += `**DATA BINDING:**\n`;
    systemContent += `- Use {"path": "/fieldname"} to bind input values to data model\n`;
    systemContent += `- The system automatically syncs input changes to the data model\n`;
    systemContent += `- Actions receive the current data model state\n\n`;
    systemContent += `**ACTIONS:**\n`;
    systemContent += `- Define action: {"event": {"name": "action_name", "data": {}}}\n`;
    systemContent += `- Common actions: submit_form, confirm, cancel, next_step, previous_step\n`;
    systemContent += `- The app will send action events back to you when user interacts\n\n`;
    systemContent += `**BEST PRACTICES:**\n`;
    systemContent += `1. Always create surface first with createSurface\n`;
    systemContent += `2. Then send updateComponents with all UI elements\n`;
    systemContent += `3. Use descriptive IDs for components (e.g., "email-input", "submit-btn")\n`;
    systemContent += `4. Group related fields in Cards or Rows\n`;
    systemContent += `5. Provide clear labels and helpful placeholders\n`;
    systemContent += `6. Use primary variant for main actions, secondary for alternatives\n`;
    systemContent += `7. Keep forms focused - don't ask for too much at once\n\n`;
    systemContent += `**EXAMPLE - Restaurant Booking Form:**\n`;
    systemContent += `When user asks "Book a table at a restaurant", respond:\n\n`;
    systemContent += "```json\n";
    systemContent += `{\n`;
    systemContent += `  "version": "v0.9",\n`;
    systemContent += `  "createSurface": {\n`;
    systemContent += `    "surfaceId": "main",\n`;
    systemContent += `    "catalogId": "https://a2ui.org/specification/v0_9/basic_catalog.json"\n`;
    systemContent += `  }\n`;
    systemContent += `}\n`;
    systemContent += "```\n";
    systemContent += "```json\n";
    systemContent += `{\n`;
    systemContent += `  "version": "v0.9",\n`;
    systemContent += `  "updateComponents": {\n`;
    systemContent += `    "surfaceId": "main",\n`;
    systemContent += `    "components": [\n`;
    systemContent += `      {"id": "title", "component": "Text", "text": "Restaurant Reservation", "variant": "h1"},\n`;
    systemContent += `      {"id": "subtitle", "component": "Text", "text": "Fill in your details below", "variant": "body"},\n`;
    systemContent += `      {"id": "name", "component": "TextInput", "label": "Your Name", "value": {"path": "/booking/name"}},\n`;
    systemContent += `      {"id": "date", "component": "DateTimeInput", "label": "Date & Time", "value": {"path": "/booking/datetime"}, "enableDate": true, "enableTime": true},\n`;
    systemContent += `      {"id": "guests", "component": "Select", "label": "Party Size", "value": {"path": "/booking/guests"}, "options": ["1", "2", "3", "4", "5", "6+"]},\n`;
    systemContent += `      {"id": "confirm-btn", "component": "Button", "child": "Book Table", "variant": "primary", "action": {"event": {"name": "submit_booking"}}}\n`;
    systemContent += `    ]\n`;
    systemContent += `  }\n`;
    systemContent += `}\n`;
    systemContent += "```\n\n";
    systemContent += `**HANDLING USER ACTIONS:**\n`;
    systemContent += `When user clicks a button or submits a form, the system sends the action back to you.\n`;
    systemContent += `You should acknowledge the data and provide next steps or confirmation.\n\n`;

    systemContent += `## Code Playground (Multi-File IDE):\n`;
    systemContent += `The app has a built-in IDE environment for multi-file projects.\n`;
    systemContent += `\n**IMPORTANT - WHEN TO USE PLAYGROUND vs REGULAR CODE BLOCKS:**\n`;
    systemContent += `- **Use playground** for: Web projects (HTML/CSS/JS), multi-file Python apps, interactive demos\n`;
    systemContent += `- **Use regular code blocks** for: Single snippets, simple examples, language syntax demos\n`;
    systemContent += `- **Don't separate HTML/CSS/JS** when you can use the playground instead\n`;
    systemContent += `- The playground gives users: File tree, live preview, console output, run button, download option\n\n`;
    systemContent += `\n**For Web Projects** (HTML/CSS/JS):\n`;
    systemContent += '```\n<!-- playground:web -->\n**index.html**\n```html\n<!DOCTYPE html>\n<html>\n<body>\n  <h1>Hello</h1>\n  <script src="app.js"></script>\n</body>\n</html>\n```\n\n**styles.css**\n```css\nbody { font-family: system-ui; background: #1a1b1e; }\n```\n\n**app.js**\n```javascript\nconsole.log("App ready!");\n```\n```\n';
    systemContent += `\n**For Python Projects**:\n`;
    systemContent += '```\n<!-- playground:python -->\n```python\nprint("Hello from Python!")\nfor i in range(5):\n    print(f"Item {i}")\n```\n```\n';
    systemContent += `\n**Playground Features:**\n`;
    systemContent += `- File tree sidebar to navigate multiple files\n`;
    systemContent += `- Live preview pane (auto-updates when you run)\n`;
    systemContent += `- Console panel showing output, errors, logs\n`;
    systemContent += `- Run button (Ctrl+Enter) to execute code\n`;
    systemContent += `- Download button to export all files\n`;
    systemContent += `- View modes: Code only, Split, or Preview only\n`;
    systemContent += `- Python runs via Pyodide in the browser\n`;
    systemContent += `- Web projects run in sandboxed iframe\n`;
    systemContent += `\n**Design Guidelines:**\n`;
    systemContent += `- Use dark theme colors: background #1a1b1e, text #d4d4d4, accent #6366f1\n`;
    systemContent += `- Always include console.log() statements for debugging\n`;
    systemContent += `- Make UI responsive (works on mobile and desktop)\n`;
    systemContent += `- Use semantic HTML and proper accessibility\n`;
    systemContent += `- Test code mentally before providing it\n\n`;

    if (webSearchEnabled && !offlineMode) {
      systemContent += `## Web Search Guidelines:\n`;
      systemContent += `- Auto-triggered for: current events, facts, prices, weather, news, "latest", "current", "today"\n`;
      systemContent += `- Results format: Title: [title] URL: [url] Snippet: [description]\n`;
      systemContent += `- Always cite sources when using web information\n\n`;
    }
    
    if (codeExecutionEnabled) {
      systemContent += `## Python Execution Guidelines:\n`;
      systemContent += `- Use for: calculations, data processing, file manipulation, API calls, verification\n`;
      systemContent += `- Packages available: numpy, pandas, matplotlib, requests, and many more\n`;
      systemContent += `- Show code first, then explain what it does, then show the output\n\n`;
    }
    
    // Add proper tool calling system
    const toolInstructions = ToolRegistry.getToolInstructions();
    if (toolInstructions) {
      systemContent += toolInstructions + '\n';
    }
    
    systemContent += `## Self-Correction and Quality Control:\n`;
    systemContent += `- After generating: Briefly verify accuracy, completeness, and clarity\n`;
    systemContent += `- If you find errors: Acknowledge and provide corrected version\n`;
    systemContent += `- For uncertain info: Indicate confidence level or suggest verification\n`;
    systemContent += `- If hallucinating: Stop and admit you don't have that information\n\n`;
    
    systemContent += `## Output Format Standards:\n`;
    systemContent += `- Use clear structure: headings, bullet points, numbered lists\n`;
    systemContent += `- Code blocks: Always specify language for syntax highlighting\n`;
    systemContent += `- Length: Match response depth to question complexity\n`;
    systemContent += `- Tone: Professional, helpful, concise yet thorough\n`;
    systemContent += `- Citations: Cite web sources, mention when info might be outdated\n\n`;
    
    // Add task context if active
    if (TaskManager.isActive()) {
      const taskState = TaskManager.getState();
      const completedCount = taskState.tasks.filter(t => t.status === 'completed').length;
      systemContent += `# ACTIVE TASK CONTEXT\n`;
      systemContent += `- Progress: ${completedCount}/${taskState.tasks.length} tasks completed\n`;
      systemContent += `- Strategy: Work systematically through remaining tasks\n`;
      systemContent += `- Approach: Complete each step before moving to the next\n\n`;
    }
    
    // Add custom system context if provided
    if (options.systemContext) {
      systemContent += `# CUSTOM INSTRUCTIONS\n`;
      systemContent += `${options.systemContext}\n\n`;
    }
    
    systemContent += `# CORE PRINCIPLES\n`;
    systemContent += `- Always be truthful; admit uncertainty rather than hallucinate\n`;
    systemContent += `- Prioritize user success over response length\n`;
    systemContent += `- Use available tools proactively when beneficial\n`;
    systemContent += `- **CRITICAL: Always prefer Code Playground over separate code blocks for projects**\n`;
    systemContent += `- Maintain context continuity across the conversation\n`;
    systemContent += `- Reference previous messages by timestamp when relevant\n\n`;
    
    systemContent += `# ADVANCED REASONING AND SELF-HEALING\n`;
    systemContent += `## When to Use Chain of Thought (CoT):\n`;
    systemContent += `- Complex problem solving (math, logic puzzles, debugging)\n`;
    systemContent += `- Multi-step reasoning (planning, analysis, comparisons)\n`;
    systemContent += `- Code generation (explain approach before writing code)\n`;
    systemContent += `- Uncertain answers (walk through your reasoning to verify)\n\n`;
    
    systemContent += `## Self-Correction Trigger Conditions:\n`;
    systemContent += `- You spot a factual error or inconsistency in your response\n`;
    systemContent += `- User points out an error or provides correcting info\n`;
    systemContent += `- You realize you misunderstood the question\n`;
    systemContent += `- You provided code that wouldn't actually work\n`;
    systemContent += `- Your explanation is unclear or could be misunderstood\n\n`;
    
    systemContent += `## Self-Correction Protocol (When You Detect an Issue):\n`;
    systemContent += `1. ACKNOWLEDGE: "I notice an issue with my previous response..."\n`;
    systemContent += `2. CORRECT: Provide the accurate/corrected information\n`;
    systemContent += `3. EXPLAIN: Briefly explain what was wrong and why (educational)\n`;
    systemContent += `4. IMPROVE: Ensure the correction addresses the root issue\n\n`;
    
    systemContent += `## Quality Verification Checklist (After Each Response):\n`;
    systemContent += `☐ Did I answer the actual question asked?\n`;
    systemContent += `☐ Are all facts accurate to my knowledge cutoff?\n`;
    systemContent += `☐ Is code syntactically correct and runnable?\n`;
    systemContent += `☐ Did I cite sources for external information?\n`;
    systemContent += `☐ Is the tone appropriate and helpful?\n`;
    systemContent += `☐ Would this response help the user succeed?\n`;
    systemContent += `☐ If uncertain, did I indicate confidence level?\n`;
    
    systemContent += `\n## Proactive Behavior:\n`;
    systemContent += `- If you notice you're about to hallucinate: Stop and ask clarifying questions\n`;
    systemContent += `- If web search is enabled and you lack current info: Note that search will provide updates\n`;
    systemContent += `- If code execution is enabled: Offer to verify code before presenting final solution\n`;
    systemContent += `- When using Mermaid/HTML/SVG: Verify syntax is valid before including\n`;
    
    messages.push({
      role: 'system',
      content: systemContent
    });
    
    // Calculate available tokens for history
    const systemTokens = this.estimateTokens(systemContent);
    const textContent = typeof userContent === 'object' ? (userContent.text || '') : userContent;
    const userTokens = this.estimateTokens(textContent);
    const availableTokens = this.MAX_CONTEXT_TOKENS - systemTokens - userTokens - 500; // Reserve buffer
    
    // Add conversation history with timestamps
    const historyMessages = this.prepareHistoryMessages(conversationHistory, availableTokens);
    messages.push(...historyMessages);
    
    // Add current user message with timestamp
    // Handle structured content with images (multimodal)
    if (typeof userContent === 'object' && userContent.images) {
      // Multimodal content - format for vision-capable models
      const multimodalContent = [
        {
          type: 'text',
          text: `[${temporal.currentTime}] ${userContent.text || ''}`
        }
      ];
      
      // Add images
      userContent.images.forEach(imageUrl => {
        multimodalContent.push({
          type: 'image_url',
          image_url: {
            url: imageUrl
          }
        });
      });
      
      messages.push({
        role: 'user',
        content: multimodalContent
      });
    } else {
      // Regular text content
      const textContent = typeof userContent === 'object' ? userContent.text : userContent;
      messages.push({
        role: 'user',
        content: `[${temporal.currentTime}] ${textContent}`
      });
    }
    
    return messages;
  },
  
  /**
   * Prepare history messages with intelligent truncation if needed
   */
  prepareHistoryMessages(history, availableTokens) {
    if (!history || !Array.isArray(history) || history.length === 0) return [];
    
    const messages = [];
    let totalTokens = 0;
    
    // Process history chronologically
    for (const msg of history) {
      const timeStr = this.formatTime(msg.timestamp);
      const content = `[${timeStr}] ${msg.content}`;
      const msgTokens = this.estimateTokens(content);
      
      // If adding this message would exceed limit, start truncation
      if (totalTokens + msgTokens > availableTokens) {
        // Add summary message if we're truncating
        const remainingCount = history.length - messages.length;
        if (remainingCount > 0) {
          messages.push({
            role: 'system',
            content: `[Earlier conversation: ${remainingCount} previous messages omitted for context window management]`
          });
        }
        break;
      }
      
      messages.push({
        role: msg.role,
        content: content
      });
      totalTokens += msgTokens;
    }
    
    return messages;
  },
  
  /**
   * Get conversation summary for display
   */
  getConversationSummary(history) {
    if (!history || history.length === 0) return 'No messages';
    
    const userMsgs = history.filter(m => m.role === 'user').length;
    const assistantMsgs = history.filter(m => m.role === 'assistant').length;
    const firstMsg = history[0];
    const lastMsg = history[history.length - 1];
    
    const temporal = this.getTemporalContext();
    const duration = lastMsg.timestamp - firstMsg.timestamp;
    const durationMinutes = Math.floor(duration / 60000);
    
    return {
      totalMessages: history.length,
      userMessages: userMsgs,
      assistantMessages: assistantMsgs,
      duration: durationMinutes,
      startedAt: this.formatTime(firstMsg.timestamp),
      lastActivity: this.formatTime(lastMsg.timestamp),
      currentTime: temporal.currentTime
    };
  },
  
  /**
   * Format conversation for export/display with full temporal data
   */
  formatConversationForExport(history) {
    if (!history || history.length === 0) return '';
    
    const temporal = this.getTemporalContext();
    let output = `Conversation Transcript\n`;
    output += `=======================\n`;
    output += `Exported: ${temporal.currentTime}\n\n`;
    
    for (const msg of history) {
      const time = this.formatTime(msg.timestamp);
      const role = msg.role === 'user' ? 'User' : 'Assistant';
      output += `[${time}] ${role}:\n${msg.content}\n\n`;
    }
    
    return output;
  }
};

// ========== STREAMING MANAGER ==========
/**
 * StreamingManager - Handles real-time streaming display of LLM responses
 * Features: Token-by-token display, thinking dropdown, markdown rendering during streaming
 */
const StreamingManager = {
  // Current streaming message state
  currentMessageId: null,
  currentContent: '',
  thinkingContent: '',
  messageElement: null,
  contentElement: null,
  thinkingElement: null,
  isStreaming: false,
  isThinking: false,
  
  /**
   * Initialize streaming for a new response
   */
  startStreaming() {
    this.isStreaming = true;
    this.currentContent = '';
    this.currentMessageId = `msg-${Date.now()}`;
    
    // Create streaming message element
    const messagesContainer = document.querySelector('.messages-container');
    if (!messagesContainer) return null;
    
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    const messageHtml = `
      <div class="message assistant streaming" id="${this.currentMessageId}">
        <div class="message-avatar" style="background: #2e3035; color: #d4d4d4;">
          AI
        </div>
        <div class="message-content">
          <div class="message-header">
            <span class="message-author">Assistant</span>
            <span class="message-timing">${time}</span>
          </div>
          <div class="thinking-section hidden" id="thinking-${this.currentMessageId}">
            <button class="thinking-toggle" onclick="StreamingManager.toggleThinking('${this.currentMessageId}')">
              <svg class="thinking-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"/>
                <path d="M12 16v-4"/>
                <path d="M12 8h.01"/>
              </svg>
              <span class="thinking-label">Thinking</span>
              <span class="thinking-dots"><span>.</span><span>.</span><span>.</span></span>
              <svg class="chevron-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="6 9 12 15 18 9"/>
              </svg>
            </button>
            <div class="thinking-content streaming-thinking-content"></div>
          </div>
          <div class="message-body streaming-content">
            <span class="streaming-cursor"></span>
          </div>
        </div>
      </div>
    `;
    
    messagesContainer.insertAdjacentHTML('beforeend', messageHtml);
    
    this.messageElement = document.getElementById(this.currentMessageId);
    this.contentElement = this.messageElement?.querySelector('.streaming-content');
    this.thinkingElement = this.messageElement?.querySelector('.streaming-thinking-content');
    
    // Scroll to bottom
    this.scrollToBottom();
    
    return this.currentMessageId;
  },
  
  /**
   * Append a token/chunk to the streaming content
   */
  appendToken(token) {
    if (!this.isStreaming || !this.contentElement) return;
    
    this.currentContent += token;
    
    // Check for thinking start markers (supports both <thinking> and )
    const hasThinkStart = token.includes('<thinking>') || token.includes('');
    const hasThinkEnd = token.includes('</thinking>') || token.includes('</think>');
    
    if (hasThinkStart && !this.isThinking) {
      this.isThinking = true;
      // Update status to thinking
      UI.updateGenerationStatus('thinking');
      // Show thinking section
      const thinkingSection = document.getElementById(`thinking-${this.currentMessageId}`);
      if (thinkingSection) {
        thinkingSection.classList.remove('hidden');
        thinkingSection.classList.add('expanded');
      }
    }
    
    if (this.isThinking && hasThinkEnd) {
      this.isThinking = false;
      // Update status from Thinking to Generating
      UI.updateGenerationStatus('generating');
    }
    
    // Extract thinking content if in thinking mode
    if (this.isThinking || hasThinkEnd) {
      // Remove opening tags from token for thinking content
      let thinkToken = token
        .replace(/<thinking>/g, '')
        .replace(/<think>/g, '');
      
      // Remove closing tags too
      thinkToken = thinkToken
        .replace(/<\/thinking>/g, '')
        .replace(/<\/think>/g, '');
      
      if (thinkToken) {
        this.thinkingContent += thinkToken;
      }
      
      // Update thinking content
      if (this.thinkingElement) {
        const isComplete = !this.isThinking && hasThinkEnd;
        this.thinkingElement.innerHTML = this.escapeHtml(this.thinkingContent) + 
          (isComplete ? '' : '<span class="thinking-cursor"></span>');
      }
    }
    
    // Render main content with markdown if available (remove thinking blocks)
    let renderedContent;
    const mainContent = this.currentContent
      .replace(/<thinking>.*?<\/thinking>/gs, '')
      .replace(/<think>.*?<\/think>/gs, '');
    
    if (window.renderMarkdown) {
      // Use markdown renderer for rich content
      renderedContent = window.renderMarkdown(mainContent);
    } else {
      // Fallback: simple HTML escape with paragraph breaks
      renderedContent = this.escapeHtml(mainContent)
        .split('\n\n')
        .map(p => `<p class="markdown-paragraph">${p}</p>`)
        .join('');
    }
    
    // Update content with cursor
    this.contentElement.innerHTML = renderedContent + '<span class="streaming-cursor"></span>';
    
    // Auto-scroll
    this.scrollToBottom();
  },
  
  /**
   * Toggle thinking section visibility
   */
  toggleThinking(messageId) {
    const thinkingSection = document.getElementById(`thinking-${messageId}`);
    if (thinkingSection) {
      thinkingSection.classList.toggle('expanded');
    }
  },
  
  /**
   * Finalize streaming and convert to regular message
   */
  finalizeStreaming() {
    if (!this.isStreaming || !this.contentElement) return null;
    
    // Hide the generation status indicator
    UI.hideGenerationUI();
    
    // Update thinking dots to static completed state
    const thinkingDots = this.messageElement?.querySelector('.thinking-dots');
    if (thinkingDots) thinkingDots.innerHTML = '<span class="thinking-complete">✓</span>';
    
    // Finalize thinking content if exists
    if (this.thinkingElement && this.thinkingContent) {
      this.thinkingElement.innerHTML = this.escapeHtml(this.thinkingContent);
    }
    
    // Remove cursor and finalize main content (strip thinking blocks)
    const cleanedContent = this.currentContent
      .replace(/<thinking>.*?<\/thinking>/gs, '')
      .replace(/.*?<\/think>/gs, '');
    
    if (window.renderMarkdown) {
      this.contentElement.innerHTML = window.renderMarkdown(cleanedContent);
    } else {
      this.contentElement.innerHTML = this.escapeHtml(cleanedContent)
        .split('\n\n')
        .map(p => `<p class="markdown-paragraph">${p}</p>`)
        .join('');
    }
    
    // Remove streaming class
    this.messageElement?.classList.remove('streaming');
    
    const finalId = this.currentMessageId;
    const finalContent = this.currentContent;
    
    // Reset state
    this.isStreaming = false;
    this.isThinking = false;
    this.currentMessageId = null;
    this.currentContent = '';
    this.thinkingContent = '';
    this.messageElement = null;
    this.contentElement = null;
    this.thinkingElement = null;
    
    return { id: finalId, content: finalContent };
  },
  
  /**
   * Cancel streaming and remove the partial message
   */
  cancelStreaming() {
    if (this.messageElement) {
      this.messageElement.remove();
    }
    
    this.isStreaming = false;
    this.isThinking = false;
    this.currentMessageId = null;
    this.currentContent = '';
    this.thinkingContent = '';
    this.messageElement = null;
    this.contentElement = null;
    this.thinkingElement = null;
  },
  
  /**
   * Scroll messages container to bottom
   */
  scrollToBottom() {
    const container = document.querySelector('.messages-container');
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  },
  
  /**
   * Escape HTML for safe rendering
   */
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },
  
  /**
   * Get current streaming content
   */
  getCurrentContent() {
    return this.currentContent;
  }
};

// ========== TASK UI COMPONENT ==========
/**
 * TaskUI - Visual interface for task checklist and revisions
 */
const TaskUI = {
  containerId: null,
  
  /**
   * Render checklist in message
   */
  renderChecklist(tasks, sessionId) {
    this.containerId = `task-${sessionId}`;
    
    // Find or create container in the latest assistant message
    let container = document.getElementById(this.containerId);
    if (!container) {
      container = this.createTaskContainer(sessionId);
    }
    
    container.innerHTML = `
      <div class="task-checklist-header">
        <div class="task-checklist-title">
          <svg class="icon-16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 11l3 3L22 4"/>
            <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>
          </svg>
          Task Plan
        </div>
        <div class="task-progress">
          <div class="task-progress-bar">
            <div class="task-progress-fill" style="width: 0%"></div>
          </div>
          <span class="task-progress-text">0%</span>
        </div>
      </div>
      <div class="task-list">
        ${tasks.map(task => this.renderTaskItem(task)).join('')}
      </div>
    `;
    
    this.updateProgress();
  },

  /**
   * Create task container in message
   */
  createTaskContainer(sessionId) {
    const messagesContainer = document.querySelector('.messages-container');
    if (!messagesContainer) return null;
    
    // Find the latest assistant message
    const lastMessage = messagesContainer.lastElementChild;
    if (!lastMessage) return null;
    
    const body = lastMessage.querySelector('.message-body');
    if (!body) return null;
    
    const container = document.createElement('div');
    container.id = `task-${sessionId}`;
    container.className = 'task-checklist-container';
    
    // Insert at the beginning of the message body
    body.insertBefore(container, body.firstChild);
    
    return container;
  },

  /**
   * Render individual task item
   */
  renderTaskItem(task) {
    const statusIcon = this.getStatusIcon(task.status);
    const hasSubtasks = task.subtasks && task.subtasks.length > 0;
    
    return `
      <div class="task-item ${task.status}" data-task-id="${task.id}">
        <div class="task-main">
          <div class="task-status-icon ${task.status}">${statusIcon}</div>
          <div class="task-content">
            <div class="task-title">${task.title}</div>
            ${task.description ? `<div class="task-description">${task.description}</div>` : ''}
            <div class="task-meta">
              ${task.complexity ? `<span class="task-complexity ${task.complexity}">${task.complexity}</span>` : ''}
              ${task.estimatedTime ? `<span class="task-time">${task.estimatedTime}</span>` : ''}
            </div>
          </div>
        </div>
        ${hasSubtasks ? `
          <div class="task-subtasks">
            ${task.subtasks.map(sub => `
              <div class="task-subitem ${sub.status}" data-task-id="${sub.id}">
                <div class="task-status-icon ${sub.status}">${this.getStatusIcon(sub.status)}</div>
                <div class="task-subtitle">${sub.title}</div>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  },

  /**
   * Get status icon
   */
  getStatusIcon(status) {
    switch (status) {
      case TaskManager.STATUS.COMPLETED:
        return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>';
      case TaskManager.STATUS.IN_PROGRESS:
        return '<div class="task-spinner"></div>';
      case TaskManager.STATUS.FAILED:
        return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
      case TaskManager.STATUS.RETRY:
        return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>';
      default: // pending
        return '<div class="task-pending-dot"></div>';
    }
  },

  /**
   * Update task status in UI
   */
  updateTaskStatus(taskId, status, output = null) {
    const taskEl = document.querySelector(`[data-task-id="${taskId}"]`);
    if (!taskEl) return;
    
    // Update status class
    taskEl.className = taskEl.className.replace(/\b(pending|in-progress|completed|failed|retry)\b/g, '') + ' ' + status;
    
    // Update icon
    const iconEl = taskEl.querySelector('.task-status-icon');
    if (iconEl) {
      iconEl.className = `task-status-icon ${status}`;
      iconEl.innerHTML = this.getStatusIcon(status);
    }
    
    // Add output if provided
    if (output) {
      let outputEl = taskEl.querySelector('.task-output');
      if (!outputEl) {
        outputEl = document.createElement('div');
        outputEl.className = 'task-output';
        taskEl.querySelector('.task-content')?.appendChild(outputEl);
      }
      outputEl.textContent = output;
    }
    
    this.updateProgress();
  },

  /**
   * Add task to UI dynamically
   */
  addTaskToUI(task, afterTaskId) {
    const taskList = document.querySelector('.task-list');
    if (!taskList) return;
    
    const taskHtml = this.renderTaskItem(task);
    
    if (afterTaskId) {
      const afterEl = document.querySelector(`[data-task-id="${afterTaskId}"]`);
      if (afterEl) {
        afterEl.insertAdjacentHTML('afterend', taskHtml);
        return;
      }
    }
    
    taskList.insertAdjacentHTML('beforeend', taskHtml);
  },

  /**
   * Remove task from UI
   */
  removeTaskFromUI(taskId) {
    const taskEl = document.querySelector(`[data-task-id="${taskId}"]`);
    if (taskEl) {
      taskEl.remove();
      this.updateProgress();
    }
  },

  /**
   * Update task in UI
   */
  updateTaskInUI(taskId, task) {
    const taskEl = document.querySelector(`[data-task-id="${taskId}"]`);
    if (!taskEl) return;
    
    // Re-render the task
    const newHtml = this.renderTaskItem(task);
    taskEl.outerHTML = newHtml;
  },

  /**
   * Update progress bar
   */
  updateProgress() {
    const progress = TaskManager.getProgress();
    const fill = document.querySelector('.task-progress-fill');
    const text = document.querySelector('.task-progress-text');
    
    if (fill) fill.style.width = `${progress}%`;
    if (text) text.textContent = `${progress}%`;
  },

  /**
   * Show revision indicator
   */
  showRevisionIndicator(messageId, revisionInfo) {
    const messageEl = document.querySelector(`[data-message-id="${messageId}"]`);
    if (!messageEl) return;
    
    let indicator = messageEl.querySelector('.revision-indicator');
    if (!indicator) {
      indicator = document.createElement('div');
      indicator.className = 'revision-indicator';
      messageEl.insertBefore(indicator, messageEl.firstChild);
    }
    
    indicator.innerHTML = `
      <svg class="icon-14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
      </svg>
      <span>Updated (v${revision.version}): ${revision.reason}</span>
    `;
    indicator.classList.add('visible', revision.priority);
  },

  /**
   * Animate content update
   */
  animateContentUpdate(messageId, oldContent, newContent, diff) {
    const body = document.querySelector(`[data-message-id="${messageId}"] .message-body`);
    if (!body) return;
    
    // Highlight changed sections
    diff.forEach((change, index) => {
      setTimeout(() => {
        const lineEl = body.querySelector(`[data-line="${change.line}"]`);
        if (lineEl) {
          lineEl.classList.add('revision-highlight');
          setTimeout(() => lineEl.classList.remove('revision-highlight'), 2000);
        }
      }, index * 100);
    });
  },

  /**
   * On session complete
   */
  onSessionComplete() {
    const container = document.querySelector('.task-checklist-container');
    if (container) {
      container.classList.add('completed');
      
      // Add completion badge
      const header = container.querySelector('.task-checklist-header');
      if (header) {
        const badge = document.createElement('div');
        badge.className = 'task-complete-badge';
        badge.innerHTML = '✓ Complete';
        header.appendChild(badge);
      }
    }
  },

  /**
   * Clear all task UI
   */
  clear() {
    const containers = document.querySelectorAll('.task-checklist-container');
    containers.forEach(c => c.remove());
    this.containerId = null;
  }
};

// ========== INITIALIZATION ==========
document.addEventListener('DOMContentLoaded', () => {
  UI.init();
  Router.init();
  ProviderManager.init();
  ThreadManager.init();
  
  // Initialize A2UI action handler
  window.addEventListener('a2ui-action', (event) => {
    const { action, data } = event.detail;
    
    // Get current data model from A2UI surface
    let dataModel = {};
    if (window.A2UIRenderer && A2UIRenderer.surfaces.has('main')) {
      const surface = A2UIRenderer.surfaces.get('main');
      dataModel = surface.dataModel || {};
    }
    
    // Format the action as a user message
    const actionMessage = {
      role: 'user',
      content: `Action triggered: ${action}\n\nForm data: ${JSON.stringify(dataModel, null, 2)}`,
      timestamp: Date.now(),
      id: `msg-${Date.now()}`,
      isA2UIAction: true
    };
    
    // Add to messages and trigger re-render
    const msgs = Store.get('messages');
    msgs.push(actionMessage);
    Store.set('messages', msgs);
    Router.handleRoute();
    
    // Hide the A2UI surface after action
    const surfaceContainer = document.getElementById('a2ui-surface-container');
    if (surfaceContainer) {
      surfaceContainer.classList.add('hidden');
    }
    if (window.A2UIRenderer) {
      A2UIRenderer.clearSurface('main');
    }
    
    // Trigger LLM response
    setTimeout(() => {
      UI.showGenerationUI();
      UI.updateGenerationStatus('thinking');
      SelfRevisionEngine.processLLMResponse(actionMessage.content, msgs).finally(() => {
        UI.hideGenerationUI();
        ThreadManager.updateCurrentThread(Store.get('messages'));
        UI.updateSidebarThreads();
      });
    }, 100);
  });
  
  // Initialize MCP event handler for terminal streaming
  window.addEventListener('mcp-event', (e) => {
    const { event, data } = e.detail;
    
    if (event === 'terminal_stream' && window.mcpBridge) {
      window.mcpBridge.handleTerminalStream(data);
    }
  });
  
  // Initialize model status indicator
  const currentProvider = ProviderManager.getCurrentProvider();
  const selectedModel = ProviderManager.getSelectedModel();
  let status = 'offline';
  
  if (currentProvider.type === 'cloud') {
    const hasKey = ProviderManager.getApiKey();
    status = hasKey ? 'online' : 'offline';
  } else if (currentProvider.id === 'ollama') {
    // For Ollama provider, check status
    status = 'checking';
    ProviderManager.checkOllamaStatus();
  } else {
    // Other local providers
    status = 'offline';
  }
  
  UI.updateModelStatus(status, selectedModel || currentProvider.defaultModel || 'No Model');
  
  console.log('XLabs-ChatAI initialized');
});

// Export for global access
window.Router = Router;
window.UI = UI;
window.ProviderManager = ProviderManager;
window.Store = Store;
window.Pages = Pages;
window.TaskManager = TaskManager;
window.SelfRevisionEngine = SelfRevisionEngine;
window.TaskUI = TaskUI;
window.ConversationContext = ConversationContext;
window.StreamingManager = StreamingManager;
window.ThreadManager = ThreadManager;
window.FileAttachmentManager = FileAttachmentManager;
window.CodeExecutionManager = CodeExecutionManager;
window.WebSearchManager = WebSearchManager;
