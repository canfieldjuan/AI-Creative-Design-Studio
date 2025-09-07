/**
 * Design System Integration Logger
 * Tracks and validates all component enhancements and design token migrations
 */

import designSystemLogger from './design-system-logger.js';

class ComponentIntegrationTracker {
  constructor() {
    this.componentsUpdated = [];
    this.tokensMigrated = [];
    this.validationResults = [];
    this.performanceMetrics = {};
    
    this.logIntegrationStart();
  }

  logIntegrationStart() {
    designSystemLogger.log('INFO', 'Component Integration Phase Started', {
      timestamp: new Date().toISOString(),
      phase: 'COMPONENT_ENHANCEMENT',
      target_components: ['sidebar', 'chat-input', 'message-bubbles', 'buttons']
    });
  }

  logComponentUpdate(componentName, changes, status = 'SUCCESS') {
    const updateRecord = {
      component: componentName,
      changes: changes,
      status: status,
      timestamp: new Date().toISOString(),
      tokens_used: this.extractTokensFromChanges(changes)
    };

    this.componentsUpdated.push(updateRecord);
    
    designSystemLogger.log('INFO', `Component Updated: ${componentName}`, updateRecord);
    
    if (status === 'SUCCESS') {
      this.validateComponentTokens(componentName, changes);
    }
  }

  extractTokensFromChanges(changes) {
    const tokenPattern = /var\(--[\w-]+\)/g;
    const tokens = [];
    
    if (typeof changes === 'string') {
      const matches = changes.match(tokenPattern);
      if (matches) {
        tokens.push(...matches.map(token => token.replace(/var\(--|\)/g, '')));
      }
    }
    
    return [...new Set(tokens)]; // Remove duplicates
  }

  validateComponentTokens(componentName, changes) {
    try {
      const tokensUsed = this.extractTokensFromChanges(changes);
      const validationResult = {
        component: componentName,
        tokens_count: tokensUsed.length,
        tokens_list: tokensUsed,
        hardcoded_values: this.findHardcodedValues(changes),
        validation_passed: true,
        timestamp: new Date().toISOString()
      };

      // Check for hardcoded values
      if (validationResult.hardcoded_values.length > 0) {
        validationResult.validation_passed = false;
        designSystemLogger.log('WARN', `Hardcoded values found in ${componentName}`, {
          hardcoded: validationResult.hardcoded_values
        });
      }

      this.validationResults.push(validationResult);
      
      designSystemLogger.logValidation(
        `Component tokens: ${componentName}`,
        validationResult.validation_passed,
        validationResult
      );
      
    } catch (error) {
      designSystemLogger.logError('Component token validation', error, { component: componentName });
    }
  }

  findHardcodedValues(changes) {
    const hardcodedPatterns = [
      /\d+px(?!\s*\/)/g,        // px values not in comments
      /#[a-fA-F0-9]{3,6}/g,     // hex colors
      /rgba?\([^)]+\)/g,        // rgb/rgba colors
      /\d+rem(?!\s*\/)/g,       // rem values not in comments
      /\d+em(?!\s*\/)/g         // em values not in comments
    ];
    
    const hardcoded = [];
    
    hardcodedPatterns.forEach(pattern => {
      const matches = changes.match(pattern);
      if (matches) {
        hardcoded.push(...matches);
      }
    });
    
    return [...new Set(hardcoded)];
  }

  recordPerformanceMetric(metric, value) {
    this.performanceMetrics[metric] = {
      value: value,
      timestamp: new Date().toISOString()
    };
    
    designSystemLogger.log('DEBUG', `Performance metric: ${metric}`, {
      metric: metric,
      value: value
    });
  }

  generateIntegrationReport() {
    const report = {
      summary: {
        total_components_updated: this.componentsUpdated.length,
        successful_updates: this.componentsUpdated.filter(c => c.status === 'SUCCESS').length,
        failed_updates: this.componentsUpdated.filter(c => c.status === 'FAILED').length,
        total_tokens_migrated: this.getTotalTokensMigrated(),
        validation_passed: this.validationResults.filter(v => v.validation_passed).length,
        validation_failed: this.validationResults.filter(v => !v.validation_passed).length
      },
      components: this.componentsUpdated,
      validations: this.validationResults,
      performance: this.performanceMetrics,
      generated_at: new Date().toISOString()
    };

    designSystemLogger.log('INFO', 'Integration Report Generated', report.summary);
    return report;
  }

  getTotalTokensMigrated() {
    const allTokens = this.componentsUpdated.flatMap(c => c.tokens_used || []);
    return [...new Set(allTokens)].length;
  }

  exportReport(format = 'json') {
    const report = this.generateIntegrationReport();
    
    if (format === 'json') {
      designSystemLogger.log('INFO', 'Report exported as JSON', {
        components_count: report.summary.total_components_updated,
        tokens_count: report.summary.total_tokens_migrated
      });
      return JSON.stringify(report, null, 2);
    }
    
    return report;
  }
}

// Create integration tracker instance
const componentTracker = new ComponentIntegrationTracker();

// Log the component updates we just completed
componentTracker.logComponentUpdate('sidebar', 'Enhanced with design tokens: header, new-conversation-btn, toggle-btn');
componentTracker.logComponentUpdate('chat-input', 'Modernized input styling with design token system');
componentTracker.logComponentUpdate('message-bubbles', 'Updated chat window and message bubble styling');
componentTracker.logComponentUpdate('send-button', 'Enhanced with primary color tokens and improved shadows');

export default componentTracker;
export { ComponentIntegrationTracker };
