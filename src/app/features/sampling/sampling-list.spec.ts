import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { SamplingService } from '../../services/sampling.service';
import { UiNotificationService } from '../../services/ui-notification.service';
import { SamplingList } from './sampling-list';

describe('SamplingList', () => {
  const getPage = vi.fn();
  const error = vi.fn();
  let list: SamplingList;

  beforeEach(() => {
    getPage.mockReset();
    error.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: SamplingService, useValue: { getPage } },
        { provide: UiNotificationService, useValue: { error } }
      ]
    });
    list = new SamplingList('buyers', TestBed.inject(SamplingService), TestBed.inject(UiNotificationService));
  });

  it('uses a lookahead to expose only existing pages and backs up after deletion', async () => {
    const first = Array.from({ length: 25 }, (_, id) => ({ id }));
    getPage.mockResolvedValueOnce(first).mockResolvedValueOnce([{ id: 25 }]);
    list.search = '  cotton  ';
    await list.load(1);
    expect(getPage).toHaveBeenNthCalledWith(1, 'buyers', 1, 25, 'cotton');
    expect(list.hasNext()).toBe(true);

    getPage.mockResolvedValueOnce([]).mockResolvedValueOnce(first).mockResolvedValueOnce([]);
    await list.load(2);
    expect(list.page()).toBe(1);
    expect(list.hasNext()).toBe(false);
    expect(list.records()).toEqual(first);
  });

  it('does not replace a newer resource with a stale response', async () => {
    let finish!: (records: object[]) => void;
    getPage.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce([{ id: 2 }]);
    const oldRequest = list.load();
    list.setPath('Colors');
    await list.load();
    finish([{ id: 1 }]);
    await oldRequest;
    expect(list.records()).toEqual([{ id: 2 }]);
  });
});
