// Reproduce the pre-comparison schema without changing the checked-in sources.
// Keep the old warnings covered when assets are cached across releases.
export async function interceptF06(page, mutate) {
  await page.route('**/data/form_schemas.json*', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    mutate(json.forms.F06);
    await route.fulfill({ response, json });
  });
}

export function pendingF06(page) {
  return interceptF06(page, (form) => {
    form.template.verification = 'PENDING_HIKOREA';
    delete form.template.verifiedAgainst;
    form.support.status = 'PARTIAL';
  });
}
