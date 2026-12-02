// Start every state image while the visitor is still at the laboratory door.
// Keep decoded Image objects alive so a power/history click only changes state.
export const DECODER_SPRITES = Object.freeze([
  'body.png', 'ui_dec_black_screen.png', 'ui_dec_steklo.png',
  'ui_dec_btn_vkl_e.png', 'ui_dec_btn_vkl_t.png',
  ...Array.from({length: 5}, (_, count) => `ui_dec_light_${count}.png`),
  ...['0','1','2','3','4','5','6','7','8','9','del','bs','enter','esc','up','down']
    .map(key => `ui_dec_btn_${key}_t.png`),
].map(name => `assets/decoder/${name}`));

export function preloadDecoderSprites(resolveAsset, createImage = () => new Image()) {
  const images = new Map();
  const decoding = [];
  function allocate(file) {
    const image = createImage();
    const url = resolveAsset(file);
    image.loading = 'eager';
    image.decoding = 'async';
    if (file.includes('ui_dec_btn_vkl_')) image.fetchPriority = 'high';
    image.src = url;
    // A failed download/decoder must not reject an unobserved promise or block
    // input. The normal image URL still permits a later browser retry.
    decoding.push(Promise.resolve().then(() => image.decode?.()).then(
      () => ({status: 'fulfilled'}), reason => ({status: 'rejected', reason}),
    ));
    return {image, url, claimed: false};
  }
  for (const file of DECODER_SPRITES) images.set(file, allocate(file));

  function mountStates(template, files) {
    const id = template.id;
    const initialAlt = template.alt;
    const states = files.map(file => {
      const cached = images.get(file);
      if (!cached) throw new Error(`Unknown decoder sprite: ${file}`);
      // A second lamp column needs distinct DOM nodes, not a moved first column.
      const entry = cached.claimed ? allocate(file) : cached;
      entry.claimed = true;
      const image = entry.image;
      for (const {name, value} of template.attributes) {
        if (!['src', 'id', 'alt', 'hidden'].includes(name)) image.setAttribute(name, value);
      }
      image.hidden = true;
      image.alt = '';
      return image;
    });
    template.replaceWith(...states);
    function show(index, alt = initialAlt) {
      if (!Number.isInteger(index) || !states[index]) throw new RangeError('Invalid sprite state');
      for (let i = 0; i < states.length; i++) {
        const image = states[i];
        image.hidden = i !== index;
        if (i === index) {
          if (id) image.id = id;
          image.alt = alt;
        } else {
          image.removeAttribute('id');
          image.alt = '';
        }
      }
    }
    show(0);
    return {show, images: states};
  }

  return {
    images,
    get ready() { return Promise.all(decoding); },
    url: file => images.get(file)?.url || resolveAsset(file),
    // Keep every variant mounted. Changing src, even to a warmed URL, can
    // revalidate with max-age=0; toggling hidden never starts another request.
    mountPower: template => mountStates(template, ['e','t'].map(state => `assets/decoder/ui_dec_btn_vkl_${state}.png`)),
    mountLamps: template => mountStates(template, Array.from({length: 5}, (_, count) => `assets/decoder/ui_dec_light_${count}.png`)),
  };
}
