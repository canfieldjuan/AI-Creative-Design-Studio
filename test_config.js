// test_config.js - Node.js script to test configuration loading
import { readFileSync } from 'fs';
import { pathToFileURL } from 'url';

console.log('=== FRONTEND CONFIGURATION TEST ===\n');

// Simulate browser environment globals
global.window = undefined;
global.process = { env: {} };

// Mock fetch for YAML loading
global.fetch = async (url) => {
  console.log(`Mocking fetch for: ${url}`);
  if (url.includes('config.yaml')) {
    const yamlContent = readFileSync('./src/config.yaml', 'utf8');
    return {
      ok: true,
      text: async () => yamlContent
    };
  }
  throw new Error('File not found');
};

async function testConfig() {
  try {
    // Import the config loader
    const configLoaderPath = pathToFileURL('./src/configLoader.js').href;
    const { default: configLoader } = await import(configLoaderPath);
    
    console.log('1. Initializing configuration...');
    const config = await configLoader.initialize();
    
    console.log('2. Configuration loaded successfully:');
    console.log(`   API Gateway: ${config.services.api_gateway.base_url}`);
    console.log(`   Orchestration: ${config.services.orchestration_server.base_url}`);
    console.log(`   API Key: ${config.authentication.default_api_key}`);
    console.log(`   Timeout: ${config.services.api_gateway.timeout_ms}ms`);
    
    console.log('\n3. Port comparison:');
    console.log(`   OLD API Gateway port: 8403 (hardcoded)`);
    console.log(`   NEW API Gateway port: ${new URL(config.services.api_gateway.base_url).port}`);
    console.log(`   OLD Orchestration port: 8401 (hardcoded)`);
    console.log(`   NEW Orchestration port: ${new URL(config.services.orchestration_server.base_url).port}`);
    
    console.log('\n✅ Configuration test PASSED');
    
  } catch (error) {
    console.error('❌ Configuration test FAILED:', error.message);
    process.exit(1);
  }
}

testConfig();