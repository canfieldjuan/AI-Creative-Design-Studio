// configLoader.js - Dynamic configuration loader with robust error handling and logging

class ConfigLogger {
  constructor(enabled = false) {
    this.enabled = enabled;
    this.logs = [];
  }

  log(level, message, data = null) {
    const timestamp = new Date().toISOString();
    const entry = { timestamp, level, message, data };
    this.logs.push(entry);
    
    if (this.enabled) {
      console.log(`[CONFIG-${level.toUpperCase()}] ${timestamp}: ${message}`, data || '');
    }
  }

  info(message, data = null) { this.log('info', message, data); }
  warn(message, data = null) { this.log('warn', message, data); }
  error(message, data = null) { this.log('error', message, data); }
  
  getLogs() { return [...this.logs]; }
}

class ConfigLoader {
  constructor() {
    this.config = null;
    this.isLoaded = false;
    this.logger = new ConfigLogger(false);
    this.fallbackConfig = this.createFallbackConfig();
  }

  createFallbackConfig() {
    return {
      services: {
        api_gateway: {
          base_url: "http://localhost:8000",
          timeout_ms: 30000,
          max_retries: 3,
          retry_base_delay_ms: 400
        },
        orchestration_server: {
          base_url: "http://localhost:8404", 
          artifacts_path: "/artifacts",
          timeout_ms: 30000
        }
      },
      authentication: {
        api_key_header: "X-API-Key",
        default_api_key: "dev-api-key-123"
      },
      features: {
        streaming_enabled: true,
        file_upload_enabled: true,
        debug_logging: false
      }
    };
  }

  async loadYamlConfig() {
    this.logger.info('Starting YAML config load');
    
    try {
      const response = await fetch('/src/config.yaml');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const yamlText = await response.text();
      this.logger.info('YAML content fetched', { length: yamlText.length });
      
      const config = this.parseYaml(yamlText);
      this.logger.info('YAML parsed successfully', config);
      
      return config;
    } catch (error) {
      this.logger.error('YAML load failed', error.message);
      return null;
    }
  }

  parseYaml(yamlText) {
    const lines = yamlText.split('\n').filter(line => 
      line.trim() && !line.trim().startsWith('#')
    );
    
    const result = {};
    let currentPath = [];
    
    for (const line of lines) {
      const indent = line.length - line.trimStart().length;
      const content = line.trim();
      
      if (content.includes(':')) {
        const colonIndex = content.indexOf(':');
        const key = content.substring(0, colonIndex);
        const value = content.substring(colonIndex + 1);
        const cleanKey = key.trim();
        const cleanValue = value ? value.trim().replace(/^"|"$/g, '') : null;
        
        const depth = Math.floor(indent / 2);
        currentPath = currentPath.slice(0, depth);
        currentPath.push(cleanKey);
        
        this.setNestedValue(result, currentPath, cleanValue);
      }
    }
    
    return result;
  }

  setNestedValue(obj, path, value) {
    let current = obj;
    for (let i = 0; i < path.length - 1; i++) {
      const key = path[i];
      if (!(key in current)) {
        current[key] = {};
      }
      current = current[key];
    }
    
    const finalKey = path[path.length - 1];
    if (value !== null && value !== '') {
      current[finalKey] = this.convertValue(value);
    }
  }

  convertValue(value) {
    if (value === 'true') return true;
    if (value === 'false') return false;
    if (/^\d+$/.test(value)) return parseInt(value, 10);
    if (/^\d+\.\d+$/.test(value)) return parseFloat(value);
    return value;
  }

  async initialize() {
    if (this.isLoaded) {
      return this.config;
    }

    this.logger.info('Initializing configuration');
    
    const yamlConfig = await this.loadYamlConfig();
    if (yamlConfig) {
      this.config = this.mergeConfigs(this.fallbackConfig, yamlConfig);
      this.logger.info('Using YAML configuration');
    } else {
      this.config = this.fallbackConfig;
      this.logger.warn('Using fallback configuration');
    }

    this.isLoaded = true;
    this.logger.info('Configuration initialized', this.config);
    return this.config;
  }

  mergeConfigs(base, override) {
    const result = JSON.parse(JSON.stringify(base));
    return this.deepMerge(result, override);
  }

  deepMerge(target, source) {
    for (const key in source) {
      if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
        if (!target[key] || typeof target[key] !== 'object') {
          target[key] = {};
        }
        this.deepMerge(target[key], source[key]);
      } else {
        target[key] = source[key];
      }
    }
    return target;
  }

  getConfig() {
    return this.config;
  }
}

export default new ConfigLoader();