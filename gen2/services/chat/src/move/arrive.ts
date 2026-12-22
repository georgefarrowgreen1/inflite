// Someone who was only in the older InFlite comes across: old_<id> becomes acc_…, in every table, in one batch.
export const oldId = (gen1: string) => `old_${gen1}`;
