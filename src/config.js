import yaml from 'js-yaml';

let config = null;

async function fetchAndParseConfig() {
  try {
    const response = await fetch('/src/config/design-system-config.yaml');
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const yamlText = await response.text();
    return yaml.load(yamlText);
  } catch (error) {
    console.error("Error loading or parsing YAML config:", error);
    // Return a default/fallback config structure to prevent app crash
    return {
      ui: {
        layout: {
          sidebar: { defaultOpen: true },
          welcome: { autoShow: true }
        }
      },
      features: {
        billing: { defaultCredits: 0 }
      }
    };
  }
}

export const getConfig = async () => {
  if (!config) {
    config = await fetchAndParseConfig();
  }
  return config;
};

// This default export is for legacy parts of the app that might not be async.
// It will be populated after the first async getConfig call.
export default config;