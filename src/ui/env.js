// What this browser lets the page do. Asked once, before anything is drawn, so no button is ever shown that cannot work.
export function lookAround(w = globalThis) {
  const preview = !!w.MLW_PREVIEW, nav = w.navigator || {};
  const allowed = (feature) => { const p = w.document?.permissionsPolicy || w.document?.featurePolicy; try { return p?.allowsFeature ? p.allowsFeature(feature) : true; } catch { return true; } };
  return {
    preview,                                           // only the example places, no outside requests, no links away
    locate: !preview && !!w.isSecureContext && !!nav.geolocation && allowed('geolocation'),
    save: !preview,                                    // downloads
    print: !preview && typeof w.print === 'function',
    mail: !preview,                                    // mailto: links
    links: !preview,
    touch: !!w.matchMedia?.('(pointer: coarse)').matches,
    // sending a picture straight to another app; needs asking with a real file of the same kind
    sendsFiles: () => { try { return !preview && !!nav.canShare?.({ files: [new w.File([''], 'a.png', { type: 'image/png' })] }); } catch { return false; } },
  };
}
