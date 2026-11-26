/* Where this copy of the app sends its changes: the master sheet's sync link (a Google Apps Script web app).
   The link alone doesn't open anything; every trip also needs the setup code typed into the app.
   Leave syncUrl empty and the app runs as a preview that only saves on the phone. */
window.MARKET_CONFIG = {
  syncUrl: ""
};
