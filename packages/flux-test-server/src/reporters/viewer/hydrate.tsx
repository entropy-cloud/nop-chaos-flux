import { hydrateRoot } from 'react-dom/client';
import { ReportViewerApp, ViewerLoading } from './app.js';
import type { ViewerReport } from './types.js';

declare global {
  interface Window {
    __FLUX_REPORT__?: ViewerReport;
  }
}

const container = document.getElementById('root');
const report = window.__FLUX_REPORT__;
if (!container) {
  document.body.textContent = 'report container missing (#root)';
} else if (!report) {
  hydrateRoot(container, <ViewerLoading note="report data missing (window.__FLUX_REPORT__)" />);
} else {
  hydrateRoot(container, <ReportViewerApp report={report} />);
}
