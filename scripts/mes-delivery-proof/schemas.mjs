export const MES_PRIVATE_SENTINEL = 'MES_PRIVATE_SENTINEL_LOCAL_ONLY_7c4a91';

export function createMesSchema(variant) {
  const isCandidate = variant === 'candidate';
  const body = [
    {
      type: 'container',
      id: 'mes-region-root',
      testid: 'mes-report-region',
      body: [
        {
          type: 'button',
          id: 'btn-submit-valid',
          testid: 'mes-btn-submit-valid',
          label: 'Submit Valid Report',
          onClick: {
            action: 'mes:submitReport',
            args: {
              mode: 'valid',
              cardId: 'job-card-0004',
              lines: [
                { lineNo: 1, plannedQty: 50, stdMins: 15, completedQty: 25, scrappedQty: 0, reworkQty: 0, setupMins: 5, runMins: 8 },
                { lineNo: 2, plannedQty: 50, stdMins: 15, completedQty: 20, scrappedQty: 0, reworkQty: 0, setupMins: 4, runMins: 7 },
              ],
            },
          },
        },
        {
          type: 'button',
          id: 'btn-illegal-transition',
          testid: 'mes-btn-illegal-transition',
          label: 'Trigger Illegal Transition',
          onClick: {
            action: 'mes:mutateCard',
            args: {
              id: 'job-card-0001',
              mutation: 'completeJob',
            },
          },
        },
        {
          type: 'button',
          id: 'btn-submit-conservation',
          testid: 'mes-btn-submit-conservation',
          label: 'Trigger Conservation Guard',
          onClick: {
            action: 'mes:submitReport',
            args: {
              mode: 'conservation-violation',
              cardId: 'job-card-0002',
              lines: [
                { lineNo: 1, plannedQty: 60, stdMins: 15, completedQty: 50, scrappedQty: 20, reworkQty: 0, setupMins: 5, runMins: 5 },
              ],
            },
          },
        },
      ],
    },
  ];

  if (isCandidate) {
    body[0].body.push(
      {
        type: 'container',
        id: 'mes-shift-control',
        testid: 'mes-shift-control',
        body: [
          {
            type: 'text',
            id: 'mes-shift-input',
            testid: 'mes-shift-input',
            text: '${shift}',
          },
          {
            type: 'button',
            id: 'mes-shift-night-btn',
            testid: 'mes-shift-night-btn',
            label: 'Set Night Shift',
            onClick: {
              action: 'setValue',
              args: { path: 'shift', value: 'NIGHT' },
            },
          },
          {
            type: 'text',
            id: 'mes-shift-warning',
            testid: 'mes-shift-warning',
            text: 'NIGHT_SUPERVISOR_REQUIRED',
            visible: "${shift === 'NIGHT' && !nightSupervisor}",
          },
        ],
      },
      {
        type: 'button',
        id: 'btn-parallel-fail',
        testid: 'mes-btn-parallel-fail',
        label: 'Run Parallel Proof',
        onClick: {
          action: 'setValue',
          parallel: [
            {
              action: 'mes:submitReport',
              args: {
                mode: 'write-parallel',
                delayMs: 80,
                cardId: 'job-card-0004',
                privateNote: MES_PRIVATE_SENTINEL,
                lines: [
                  { lineNo: 1, plannedQty: 50, stdMins: 15, completedQty: 18, scrappedQty: 0, reworkQty: 0, setupMins: 4, runMins: 6 },
                ],
              },
            },
            {
              action: 'mes:submitReport',
              args: {
                mode: 'fail-parallel',
                delayMs: 20,
                cardId: 'job-card-0004',
                privateNote: MES_PRIVATE_SENTINEL,
              },
            },
          ],
        },
      },
    );
  }

  return {
    type: 'page',
    id: 'mes-delivery-hardening-page',
    title: isCandidate ? 'MES Work Reporting (Candidate)' : 'MES Work Reporting (Baseline)',
    data: {
      shift: 'DAY',
      nightSupervisor: '',
    },
    body,
  };
}

export function createMesRegistration(_variant) {
  return {
    defaults: true,
    renderers: [],
    plugins: [],
  };
}

export function createStaticNegativeAssets(kind) {
  if (kind === 'unknown-renderer') {
    return [
      {
        id: 'mes-work-reporting.page.json',
        schema: {
          type: 'page',
          body: [{ type: 'mes-removed-nonexistent-widget' }],
        },
      },
    ];
  }
  if (kind === 'invalid-action-shape') {
    return [
      {
        id: 'mes-work-reporting.page.json',
        schema: {
          type: 'page',
          body: [
            {
              type: 'button',
              label: 'Broken Action',
              onClick: { action: 12345 },
            },
          ],
        },
      },
    ];
  }
  if (kind === 'dynamic-selector') {
    return [
      {
        id: 'mes-work-reporting.page.json',
        schema: {
          type: 'page',
          body: [
            {
              type: 'button',
              label: 'Dynamic Target',
              onClick: { action: '${dynamicMesAction}' },
            },
          ],
        },
      },
    ];
  }
  throw new Error(`Unknown negative asset kind: ${kind}`);
}
