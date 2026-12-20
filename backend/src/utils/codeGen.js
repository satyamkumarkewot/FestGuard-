/**
 * Generates the next sequential unique code for a Mongoose model (e.g. EVT-31, VEN-11, VOL-51)
 * by inspecting existing numeric suffixes instead of countDocuments().
 */
export async function nextSequentialCode(Model, prefix) {
  const docs = await Model.find({}, { code: 1 }).lean();
  const pattern = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  let maxNum = 0;
  for (const d of docs) {
    const m = String(d.code || '').match(pattern);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  let candidateNum = maxNum + 1;
  let candidate = `${prefix}-${String(candidateNum).padStart(2, '0')}`;
  while (await Model.exists({ code: candidate })) {
    candidateNum += 1;
    candidate = `${prefix}-${String(candidateNum).padStart(2, '0')}`;
  }
  return candidate;
}

export async function createWithUniqueCode(Model, prefix, explicitCode, buildDoc) {
  if (explicitCode) {
    return Model.create(buildDoc(explicitCode));
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = await nextSequentialCode(Model, prefix);
    try {
      return await Model.create(buildDoc(code));
    } catch (err) {
      if (err?.code === 11000 && err?.keyPattern?.code && attempt < 4) {
        continue;
      }
      throw err;
    }
  }
  const fallback = `${prefix}-${Date.now().toString().slice(-4)}`;
  return Model.create(buildDoc(fallback));
}

export async function safeRunCrisisScan(runCrisisScan, label) {
  try {
    await runCrisisScan();
  } catch (err) {
    console.warn(`[CrisisScan] Non-fatal scan error after ${label}:`, err.message);
  }
}
