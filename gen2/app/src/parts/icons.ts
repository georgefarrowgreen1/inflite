// InFlite's icons, to choose from: for a browser's tab and Home Screen (public/theme.js), or the iPhone app's (ios/App/BridgeWords.swift).
export const ICONS = ([['porcelain', 'Porcelain'], ['daybreak', 'Daybreak'], ['petal', 'Petal']] as const).map(([value, label]) => ({ value, label, light: `/icons/${value}/light.svg`, dark: `/icons/${value}/dark.svg` }));
