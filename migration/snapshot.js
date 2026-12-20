(() => {
  const data = { format: 'otofy-alpha', version: 1 };
  let found = false;
  const ids = new Map();
  function ref(id) {
    if (typeof id !== 'string' || !id) throw Error();
    if (/^[\w.-]{1,128}$/.test(id)) return id;
    if (!ids.has(id)) ids.set(id, 'alpha-local-' + ids.size);
    return ids.get(id);
  }
  function track({ id, title, artist, album, duration, source }) {
    return { id: ref(id), title, artist, album, duration, source };
  }
  const fields = {
    cached_tracks: track,
    playlists: ({ name, isPinned, tracks }) => ({ name, isPinned, tracks: (tracks ?? []).map(track) }),
    liked: ref, downloaded: ref, recents: ref,
  };
  for (const [field, project] of Object.entries(fields)) {
    const key = 'otofy_mobile_' + field;
    const value = localStorage.getItem(key);
    if (value !== null) found = true;
    data[key] = value === null ? [] : JSON.parse(value).map(project);
  }
  return found ? data : null;
})()
