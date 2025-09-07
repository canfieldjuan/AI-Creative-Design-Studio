// test_yaml_fix.js - Test YAML parser URL fix
import { readFileSync } from 'fs';

console.log('=== TESTING YAML PARSER URL FIX ===');

const yaml = readFileSync('./src/config.yaml', 'utf8');
const lines = yaml.split('\n').filter(line => line.trim() && !line.trim().startsWith('#'));

console.log('Testing URL parsing fix:');
lines.forEach(line => {
  const content = line.trim();
  if (content.includes('base_url')) {
    console.log('Original line:', content);
    
    // OLD METHOD (broken)
    const [oldKey, oldValue] = content.split(':', 2);
    console.log('OLD - Key:', oldKey.trim(), 'Value:', oldValue ? oldValue.trim().replace(/^"|"$/g, '') : null);
    
    // NEW METHOD (fixed)
    const colonIndex = content.indexOf(':');
    const key = content.substring(0, colonIndex);
    const value = content.substring(colonIndex + 1);
    const cleanValue = value ? value.trim().replace(/^"|"$/g, '') : null;
    console.log('NEW - Key:', key.trim(), 'Value:', cleanValue);
    console.log('---');
  }
});

console.log('URL parsing fix validation complete.');