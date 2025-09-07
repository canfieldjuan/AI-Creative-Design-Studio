// testConfigLoader.js - Test suite for configuration loading
import configLoader from './configLoader.js';

async function testConfigLoading() {
  console.log('=== CONFIG LOADER TEST SUITE ===');
  
  try {
    console.log('1. Testing configuration initialization...');
    const config = await configLoader.initialize();
    
    console.log('2. Validating config structure...');
    if (!config.services || !config.services.api_gateway) {
      throw new Error('Missing api_gateway configuration');
    }
    
    if (!config.services.orchestration_server) {
      throw new Error('Missing orchestration_server configuration');
    }
    
    console.log('3. Testing service endpoints...');
    const apiGatewayUrl = config.services.api_gateway.base_url;
    const orchestrationUrl = config.services.orchestration_server.base_url;
    
    console.log(`API Gateway: ${apiGatewayUrl}`);
    console.log(`Orchestration: ${orchestrationUrl}`);
    
    console.log('4. Testing endpoint connectivity...');
    await testEndpoint(apiGatewayUrl + '/health');
    await testEndpoint(orchestrationUrl + '/health');
    
    console.log('5. Configuration test PASSED');
    return true;
    
  } catch (error) {
    console.error('Configuration test FAILED:', error.message);
    return false;
  }
}

async function testEndpoint(url) {
  try {
    const response = await fetch(url, { 
      method: 'GET',
      timeout: 5000 
    });
    
    if (response.ok) {
      console.log(`✓ ${url} - OK`);
    } else {
      console.warn(`⚠ ${url} - ${response.status}`);
    }
  } catch (error) {
    console.warn(`✗ ${url} - ${error.message}`);
  }
}

export { testConfigLoading };