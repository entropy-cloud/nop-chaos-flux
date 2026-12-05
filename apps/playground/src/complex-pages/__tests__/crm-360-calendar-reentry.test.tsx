import React from 'react';
import { Toaster } from '@nop-chaos/ui';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createShowcaseEnv } from '../shared/showcase-env';
import { SchemaPage } from '../schema-page';

afterEach(cleanup);

/**
 * arm8 R4 — P1-MA31b-008 回归门：crm-customer-360「活动日历」tab 首入有数据，
 * 离开再回来不得退化为「暂无排班数据」空态（tab 往返不丢数据）。
 */
describe('arm8 R4 — P1-MA31b-008 crm-customer-360 活动日历 tab 重入', () => {
  it('calendar tab data survives leaving and re-entering the tab', async () => {
    const { env } = createShowcaseEnv();
    render(
      <>
        <SchemaPage pageId="crm-customer-360" env={env} />
        <Toaster />
      </>,
    );

    const calTab = () => screen.getByRole('tab', { name: '活动日历' });
    const tlTab = () => screen.getByRole('tab', { name: /跟进时间线/ });

    // 首入活动日历：月视图 + 事件 chip 渲染，无空态
    fireEvent.click(calTab());
    await waitFor(() => {
      expect(screen.queryByText('暂无排班数据')).toBeNull();
      expect(document.querySelector('[data-testid="crm-customer-360-calendar"]')).toBeTruthy();
    });
    const calendarBodyHasEvents = () =>
      (document.querySelector('[data-testid="crm-customer-360-calendar"]')?.textContent ?? '').length > 0;

    // 离开再回来（两次往返）
    for (let round = 0; round < 2; round += 1) {
      fireEvent.click(tlTab());
      await waitFor(() => expect(tlTab().getAttribute('aria-selected')).toBe('true'));
      fireEvent.click(calTab());
      await waitFor(() => expect(calTab().getAttribute('aria-selected')).toBe('true'));
      await waitFor(
        () => {
          expect(screen.queryByText('暂无排班数据')).toBeNull();
        },
        { timeout: 3000 },
      );
      expect(calendarBodyHasEvents()).toBe(true);
    }
  });
});
