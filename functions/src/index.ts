import * as admin from 'firebase-admin';

if (!admin.apps.length) {
  admin.initializeApp();
}

export {
  socialOAuthStart,
  socialOAuthCallback,
  refreshExpiringSocialTokens,
} from './modules/social-publisher/oauthFunctions';

export { runScheduledPublishJobs } from './modules/social-publisher/publishingFunctions';

export { socialAiGenerate } from './modules/social-publisher/aiFunctions';
