import { hydrateRoot } from 'react-dom/client';
import { ReportViewerApp } from './app.js';
import type { ViewerReport } from './types.js';

declare global {
  interface Window {
    __FLUX_REPORT__?: ViewerReport;
  }
}

const container = document.getElementById('root');
const report = window.__FLUX_REPORT__;
if (!container || !report) {
  document.body.textContent = 'report data missing (window.__FLUX_REPORT__)';
} else {
  hydrateRoot(container, <ReportViewerApp report={report} />);
}
