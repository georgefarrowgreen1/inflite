/** How a box for a recovery key is typed in: as it's written, with nothing put right as they go and nothing for a keyboard to learn. (It takes small letters
 *  and any spacing too. `inputMode` is the one of these an older iPhone app goes by) */
export const keyBox = { rows: 2, autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'characters', spellcheck: false, inputMode: 'email' } as const;
