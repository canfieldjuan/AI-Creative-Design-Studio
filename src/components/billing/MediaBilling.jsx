import { useState, useEffect, useCallback } from 'react';
import './MediaBilling.css';

const MediaBilling = ({ apiKey, baseUrl }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [billingConfig, setBillingConfig] = useState(null);
  const [usageData, setUsageData] = useState(null);

  const loadBillingConfig = async () => {
    try {
      const response = await fetch('/src/config/media-billing-config.yaml');
      const yamlText = await response.text();
      
      const yamlModule = await import('js-yaml');
      const config = yamlModule.load(yamlText);
      setBillingConfig(config);
      
      console.log('[BILLING] Config loaded:', config);
    } catch (err) {
      console.error('[BILLING] Config load failed:', err);
      setError('Failed to load billing configuration');
    }
  };

  const loadBillingData = useCallback(async () => {
    try {
      setLoading(true);
      
      const profileResponse = await fetch(`${baseUrl}/billing/profile`, {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (!profileResponse.ok) {
        throw new Error(`HTTP ${profileResponse.status}`);
      }
      
      const profile = await profileResponse.json();
      setUserProfile(profile);
      
      const usageResponse = await fetch(`${baseUrl}/billing/usage`, {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (usageResponse.ok) {
        const usage = await usageResponse.json();
        setUsageData(usage);
      }
      
      console.log('[BILLING] Data loaded:', { profile, usage: usageData });
    } catch (err) {
      console.error('[BILLING] Load failed:', err);
      setError(`Failed to load billing data: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [apiKey, baseUrl]);

  useEffect(() => {
    loadBillingData();
    loadBillingConfig();
  }, [loadBillingData]);

  const handlePlanUpgrade = async (planId) => {
    try {
      setLoading(true);
      
      const response = await fetch(`${baseUrl}/billing/upgrade`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ plan_id: planId })
      });
      
      if (!response.ok) {
        throw new Error(`Upgrade failed: ${response.status}`);
      }
      
      await loadBillingData();
      console.log('[BILLING] Upgrade successful:', planId);
    } catch (err) {
      console.error('[BILLING] Upgrade failed:', err);
      setError(`Upgrade failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="billing-container">
        <div className="billing-loading">Loading billing data...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="billing-container">
        <div className="billing-error">
          Error: {error}
          <button onClick={loadBillingData}>Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="billing-container">
      <header className="billing-header">
        <h1>AI Media Server Billing</h1>
        {userProfile && (
          <div className="credit-balance">
            Credits: {userProfile.credits_remaining}/{userProfile.credits_monthly}
          </div>
        )}
      </header>

      {billingConfig && (
        <div className="billing-plans">
          <h2>Subscription Plans</h2>
          <div className="plans-grid">
            {Object.entries(billingConfig.plans).map(([key, plan]) => (
              <div key={key} className={`plan-card ${userProfile?.current_plan === key ? 'current' : ''}`}>
                <h3>{plan.name}</h3>
                <div className="plan-price">${plan.price}/month</div>
                <div className="plan-credits">{plan.credits.monthly_limit} credits</div>
                <div className="plan-features">
                  <p>Storage: {plan.features.storage_gb}GB</p>
                  <p>Batch limit: {plan.features.batch_size_limit}</p>
                  <p>Priority: {plan.features.priority_processing ? 'Yes' : 'No'}</p>
                </div>
                {userProfile?.current_plan !== key && (
                  <button 
                    onClick={() => handlePlanUpgrade(key)}
                    className="upgrade-btn"
                  >
                    Upgrade
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default MediaBilling;