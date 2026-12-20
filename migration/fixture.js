(() => {
  const a = { id: 'yt-abcdefghijk', title: 'Alpha song', artist: 'Echo', source: 'yt', duration: 123, streamUrl: 'excluded' };
  const b = { id: 'sc-1234', title: 'Two', artist: 'Echo', source: 'sc', duration: 200 };
  const values = {
    cached_tracks: [a], playlists: [{ name: 'Alpha mix', tracks: [b, a, b], isPinned: true }],
    liked: [a.id, 'missing'], downloaded: [a.id], recents: [b.id, a.id],
  };
  for (const [key, items] of Object.entries(values)) localStorage.setItem('otofy_mobile_' + key, JSON.stringify(items));
  return { otofy_mobile_liked: values.liked, otofy_mobile_playlists: values.playlists };
})()
