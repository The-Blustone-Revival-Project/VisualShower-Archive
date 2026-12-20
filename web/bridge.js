// SPDX-License-Identifier: GPL-3.0-only
import { broadcastResponseToMainFrame } from '@azure/msal-browser/redirect-bridge';

broadcastResponseToMainFrame().catch(() => {
  document.body.textContent = 'Close this window and sign in again from the catalog.';
});
