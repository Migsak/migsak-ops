import { expect, IDS, resetData, signInAs, test } from './fixtures';

test.beforeEach(async () => {
  await resetData();
});

test.describe('admin workspace', () => {
  test('dashboard summarises the team and leaves admins out', async ({ page, asAdmin }) => {
    void asAdmin;
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByText('Working now')).toBeVisible();
    await expect(page.getByText('Updates today')).toBeVisible();
    const people = page.locator('section', { has: page.getByRole('heading', { name: 'People' }) });
    await expect(people.getByRole('link', { name: 'Asha Rao' })).toBeVisible();
    await expect(people.getByText('Ops Admin')).toHaveCount(0);
    await expect(page.getByText('Target met')).toBeVisible();
  });

  test('filters the dashboard by team', async ({ page, asAdmin }) => {
    void asAdmin;
    await page.goto('/admin');
    await page.getByRole('navigation', { name: 'Filter by team' }).getByRole('link', { name: 'Developers' }).click();
    await expect(page).toHaveURL(/team=/);
  });

  test('opens a person with activity, attendance and private notes', async ({ page, asAdmin }) => {
    void asAdmin;
    await page.goto(`/admin/people/${IDS.asha}`);
    await expect(page.getByRole('heading', { name: 'Asha Rao' })).toBeVisible();
    await page.getByRole('link', { name: 'Attendance log' }).click();
    await expect(page.getByText('Check-in history')).toBeVisible();
    await page.getByRole('link', { name: 'Details' }).click();
    await expect(page.getByText('Strong on backend work.')).toBeVisible();
  });

  test('validates the add person form', async ({ page, asAdmin }) => {
    void asAdmin;
    await page.goto('/admin/people/new');
    await page.getByRole('button', { name: 'Add person and create login' }).click();
    await expect(page.getByText('Check the highlighted fields.')).toBeVisible();
    await expect(page.getByText('Name is required.')).toBeVisible();
    await expect(page.getByText('Enter a valid email.')).toBeVisible();
  });

  test('lists tasks with status filters', async ({ page, asAdmin }) => {
    void asAdmin;
    await page.goto('/admin/tasks?status=overdue');
    await expect(page.getByRole('link', { name: 'Fix mobile navigation overlap' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Webhook signature tests' })).toHaveCount(0);
  });

  test('opens on what needs attention and hides finished work', async ({ page, asAdmin }) => {
    void asAdmin;
    await page.goto('/admin/tasks');
    await expect(page.getByRole('link', { name: 'Needs attention' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: /Questions to answer/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Attendance heatmap on the dashboard' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Overdue/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Fix mobile navigation overlap' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Responsive people table' })).toHaveCount(0);

    await page.getByRole('link', { name: 'Done', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Responsive people table' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Fix mobile navigation overlap' })).toHaveCount(0);
  });

  test('approves a leave request and the person sees the decision', async ({ page, browser, asAdmin, baseURL }) => {
    void asAdmin;
    await page.goto('/admin/leave');
    await expect(page.getByText('No requests waiting')).toBeVisible();

    // Asha requests leave in her own browser session.
    const ashaContext = await browser.newContext();
    await signInAs(ashaContext, 'asha', baseURL!);
    const asha = await ashaContext.newPage();
    await asha.goto('/leave');
    await asha.getByLabel('Reason').fill('Family function in Mysuru');
    await asha.getByRole('button', { name: 'Request leave' }).click();
    await expect(asha.getByText('Leave requested. Your manager will approve or decline it.')).toBeVisible();

    // The admin sees it on the dashboard and approves it with a note.
    await page.goto('/admin');
    await expect(page.getByText(/1 leave request is waiting for your decision/)).toBeVisible();
    await page.getByRole('link', { name: 'Review leave' }).click();
    await expect(page.getByText('Family function in Mysuru')).toBeVisible();
    await page.getByPlaceholder('Note (optional)').fill('Enjoy the function');
    await page.getByRole('button', { name: 'Approve' }).click();
    await expect(page.getByText('No requests waiting')).toBeVisible();
    await expect(page.getByRole('heading', { name: /On leave now or coming up \(1\)/ })).toBeVisible();

    // Asha sees the approval and the note.
    await asha.reload();
    await expect(asha.getByText('Approved', { exact: true })).toBeVisible();
    await expect(asha.getByText("Manager's note: Enjoy the function")).toBeVisible();
    // The leave starts today, so Asha could still cancel it herself.
    await expect(asha.getByRole('button', { name: 'Cancel leave' })).toBeVisible();

    // Asha worked that day after all, so the admin marks the leave cancelled with a reason.
    await page.getByRole('button', { name: 'Mark cancelled' }).click();
    await page.getByPlaceholder('Reason (optional)').fill('Worked that day');
    await page.getByRole('button', { name: 'Cancel leave' }).click();
    await expect(page.getByText('Nobody is on leave')).toBeVisible();
    await expect(page.getByText('Cancelled: Worked that day')).toBeVisible();

    await asha.reload();
    await expect(asha.getByText('Cancelled', { exact: true })).toBeVisible();
    await expect(asha.getByText('Cancelled: Worked that day')).toBeVisible();
    await ashaContext.close();
  });

  test('a person can cancel approved leave before it starts, and the admin cannot approve it again', async ({ page, browser, asAdmin, baseURL }) => {
    void asAdmin;
    const inThreeDays = new Date(Date.now() + 3 * 86_400_000 + 330 * 60_000).toISOString().slice(0, 10);

    const ashaContext = await browser.newContext();
    await signInAs(ashaContext, 'asha', baseURL!);
    const asha = await ashaContext.newPage();
    await asha.goto('/leave');
    await asha.getByLabel('From').fill(inThreeDays);
    await asha.getByLabel('Reason').fill('College permission visit');
    await asha.getByRole('button', { name: 'Request leave' }).click();
    await expect(asha.getByText('Leave requested. Your manager will approve or decline it.')).toBeVisible();

    await page.goto('/admin/leave');
    await page.getByRole('button', { name: 'Approve' }).click();
    await expect(page.getByText('No requests waiting')).toBeVisible();

    // Plans changed: Asha cancels the approved leave herself.
    await asha.reload();
    await asha.getByRole('button', { name: 'Cancel leave' }).click();
    await expect(asha.getByText('Cancelled', { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByText('Nobody is on leave')).toBeVisible();
    await expect(page.getByText(/by the person/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mark cancelled' })).toHaveCount(0);
    await ashaContext.close();
  });

  test('a request the person cancelled stays cancelled even if the admin then approves it', async ({ page, browser, asAdmin, baseURL }) => {
    void asAdmin;
    const ashaContext = await browser.newContext();
    await signInAs(ashaContext, 'asha', baseURL!);
    const asha = await ashaContext.newPage();
    await asha.goto('/leave');
    await asha.getByLabel('Reason').fill('Cousin wedding in Hosur');
    await asha.getByRole('button', { name: 'Request leave' }).click();
    await expect(asha.getByText('Leave requested. Your manager will approve or decline it.')).toBeVisible();

    // The admin has the request open, then Asha cancels it before the admin decides.
    await page.goto('/admin/leave');
    await expect(page.getByText('Cousin wedding in Hosur')).toBeVisible();
    await asha.getByRole('button', { name: 'Cancel request' }).click();
    await expect(asha.getByText('Cancelled', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Approve' }).click();
    await expect(page.getByText(/already decided or cancelled by the person/)).toBeVisible();
    await page.reload();
    await expect(page.getByText('No requests waiting')).toBeVisible();
    await expect(page.getByText('Nobody is on leave')).toBeVisible();
    await ashaContext.close();
  });

  test('shows repository setup with the webhook address', async ({ page, asAdmin }) => {
    void asAdmin;
    await page.goto('/admin/repos');
    await expect(page.getByText('Migsak/example-app')).toBeVisible();
    await expect(page.getByText(/\/api\/webhooks\/github/)).toBeVisible();
  });
});
