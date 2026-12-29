export function tapHaptic (win = window) {
  try {
    const tauri = win.__TAURI__
    // StoreKit identifies the iOS build.
    if (!tauri?.storekit) return

    const impact = tauri.core?.invoke?.('plugin:haptics|impact_feedback', { style: 'light' })
    Promise.resolve(impact).catch(() => {})
  } catch {}
}
