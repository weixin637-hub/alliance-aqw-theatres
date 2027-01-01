/** The emoji in the chat's picker, each with the name that screen readers say. */
const GROUPS: [string, string][] = [
  ['Movie night', '🍿 popcorn,🎬 clapper board,🎥 movie camera,🎞️ film,📺 television,🎟️ ticket,🚗 car,🛻 pickup truck,🚙 blue car,⛽ gas pump,🥤 drink,🍔 burger,🍟 fries,🌭 hot dog,🍕 pizza,🌮 taco,🍩 donut,🍪 cookie,🍫 chocolate,🍬 candy,🍭 lollipop,🍦 ice cream,🍅 tomato,🍎 apple,🥕 carrot,☕ coffee,🧋 bubble tea'],
  ['Faces', '😀 grinning,😄 happy,😂 tears of joy,🤣 rolling with laughter,🙂 slight smile,😉 wink,😊 blushing,😍 heart eyes,🥰 loved,😘 blowing a kiss,😜 silly,🤪 wild,😎 cool,🤓 nerd,🤩 star eyes,🥳 party,😏 smirk,😌 relieved,😴 sleeping,🤤 drooling,😋 tasty,🤔 thinking,🤨 raised eyebrow,😐 neutral,🙄 rolling eyes,😬 grimace,😅 nervous laugh,🥺 pleading,😢 crying,😭 sobbing,😱 screaming,😨 scared,😳 flushed,😮 surprised,🤯 mind blown,😤 huffing,😡 angry,🥶 freezing,🥵 hot,🤢 sick,💀 skull,👻 ghost,🤡 clown,👽 alien,🤖 robot,😈 devil'],
  ['Hands', '👍 thumbs up,👎 thumbs down,👏 clapping,🙌 raised hands,👋 waving,🤝 handshake,🙏 thank you,💪 strong,✌️ victory,🤞 fingers crossed,👌 okay,🤘 rock on,👊 fist bump,👀 eyes,🫡 salute,🤷 shrug,🤦 facepalm,💃 dancing'],
  ['Hearts and signs', '❤️ red heart,🧡 orange heart,💛 yellow heart,💚 green heart,💙 blue heart,💜 purple heart,🖤 black heart,💔 broken heart,💯 hundred,🔥 fire,✨ sparkles,⭐ star,🎉 party popper,💥 boom,⚡ lightning,💤 sleepy,❓ question,❗ exclamation,✅ check,❌ cross,🔊 loud,🔇 silent'],
  ['Adventure', '⚔️ crossed swords,🗡️ dagger,🛡️ shield,🏹 bow and arrow,🪄 wand,🔮 crystal ball,👑 crown,💎 gem,🏆 trophy,🐉 dragon,🦅 eagle,🐺 wolf,🦇 bat,🦄 unicorn,🐱 cat,🐶 dog,🌵 cactus,🌴 palm,🌅 sunrise,🌙 moon,🌧️ rain'],
];
export const EMOJI = GROUPS.map(([title, list]) => ({
  title,
  all: list.split(',').map((e) => ({ char: e.slice(0, e.indexOf(' ')), name: e.slice(e.indexOf(' ') + 1) })),
}));
