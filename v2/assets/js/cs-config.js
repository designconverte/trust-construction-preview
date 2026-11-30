/* Public module configuration. Preview mode: the form is simulated, nothing is stored or sent. */
window.CS_CONFIG = {
  siteId: "trust-construction",
  preview: true,
  lead: { endpoint: "api/lead.php", redirect: null, smsConsentVersion: null },
  serviceArea: { zips: [], outOfArea: "accept-with-message" },
  tracking: { mode: "off" }
};

// preview copy: the form is simulated and nothing is tracked
window.CS_CONFIG = Object.assign({}, window.CS_CONFIG, { preview: true });
window.CS_CONFIG.lead = Object.assign({}, window.CS_CONFIG.lead, { endpoint: '/trust-construction-preview/v2/api/lead.php', redirect: null });
window.CS_CONFIG.tracking = Object.assign({}, window.CS_CONFIG.tracking, { mode: 'off', ga4: null, metaPixel: null, googleAds: null, gtm: null });
