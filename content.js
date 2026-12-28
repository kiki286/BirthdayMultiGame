// Everything you might want to change for the party is in this file.
// Restart the site after editing it (on Render, a push to main does that).

export default {
  title: "Lilli's Birthday",

  // Profile pictures: files in public/img. Each can be taken once.
  avatars: [
    { id: 'eyes', label: 'Eyes', colour: '#9fb52a' },
    { id: 'cloak', label: 'Cloaked kid', colour: '#8fa3a0' },
    { id: 'dragon', label: 'Purple dragon', colour: '#f0852d' },
    { id: 'armour', label: 'Armour and eyepatch', colour: '#a57bc9' },
    { id: 'pigtails', label: 'Pigtails', colour: '#e0463b' },
    { id: 'fishy', label: 'Winking fish', colour: '#e88fb0' },
    { id: 'monster', label: 'Eye monster', colour: '#8d6be0' },
    { id: 'bear', label: 'Sailor bear', colour: '#4fb8ac' },
    { id: 'goggles', label: 'Goggles', colour: '#cfe23f' },
    { id: 'ragdoll', label: 'Rag doll', colour: '#e8c98a' },
  ],

  // Shown as buttons on the control panel, and on the TV with the point.
  reasons: ['OOC', 'Temple', 'Poker Face', 'Mickey found', 'Other'],

  // Points are good. Players spend them on making someone else suffer, and
  // the most points left at the end wins.
  startPoints: 1,
  punishments: [
    { name: 'Drink', cost: 1, text: 'Have a drink.' },
    { name: 'Vow of Service', cost: 1, text: 'Serve Lilli for five minutes and refer to them as "my liege".' },
    { name: 'Toast', cost: 1, text: 'Make a grand toast and speech. Two minutes minimum.' },
    { name: 'Potion', cost: 2, text: 'One mystery shot.' },
  ],

  wheelCost: 3,
  // `chance` is a percentage. Slices without one share what is left equally.
  // It never leaves the server, and every slice is drawn the same size.
  wheel: [
    { name: 'Alchemist', colour: '#f0852d', ink: '#1a120e' },
    { name: 'Double Potion', colour: '#6d3f8f', ink: '#ffffff' },
    { name: 'Court Jester', chance: 10, colour: '#cfe23f', ink: '#1a120e' },
    { name: 'Betrayal', colour: '#d2332b', ink: '#ffffff', again: true },
    { name: 'Centre Cup', colour: '#1d8f8a', ink: '#ffffff' },
  ],

  // The Tourney. Last bets open when a knight reaches `halfway`.
  race: {
    finish: 8,
    halfway: 4,
    knights: [
      { id: 'loin', name: 'Sir Loin', coat: '#d2332b', trim: '#cfe23f', horse: '#e8d3a8' },
      { id: 'age', name: 'Dame Age', coat: '#1d8f8a', trim: '#f3e9c8', horse: '#7a4526' },
      { id: 'render', name: 'Sir Render', coat: '#f0852d', trim: '#5b3a78', horse: '#cfc6b4' },
      { id: 'nation', name: 'Dame Nation', coat: '#6d3f8f', trim: '#f0852d', horse: '#4a3a36' },
    ],
  },

  // Jeopardy. The first question in a category is worth 100, the next 200 and
  // so on. A question with no `q` is left off the board. One with no `a` can
  // be played, but the control panel warns you there is no answer written.
  jeopardy: {
    winnersGet: 3, // points for everyone on the winning team
    categories: [
      { name: 'Disney Parks', questions: [
        { q: 'Superstar Limo, a dark ride first planned as a high-speed paparazzi chase, was rethemed after the death of this celebrity in 1997.', a: 'Princess Diana' },
        { q: 'This president was remade as an innovative animatronic that debuted in 1964.', a: 'Abraham Lincoln' },
        { q: 'EPCOT, now a park within Disney World, stands for Experimental Prototype C____ of T____.', a: 'Community of Tomorrow' },
        { q: "The name of Disney's paid skip-the-line system, which lets you book arrival windows and replaced the free FastPass.", a: 'Lightning Lane' },
      ] },
      { name: 'Lilli Lore', questions: [
        { q: "Lilli's middle name.", a: 'Matilda' },
        { q: "Lilli's most watched film. Double points for the full title.", a: 'Birds of Prey (and the Fantabulous Emancipation of One Harley Quinn)' },
        { q: "Lilli's favourite colour.", a: 'Pink' },
        { q: "Lilli's favourite movie.", a: 'Memento' },
      ] },
      { name: 'Gamer Den', questions: [
        { q: 'Of all the horror icons in Dead by Daylight, Lilli thinks she would have the least chance of surviving this one.', a: 'Freddy Krueger' },
        { q: 'Lilli calls this Mario Party character "Beaver".', a: 'Monty Mole' },
        { q: "This Jumanji actor also appeared in Lilli's favourite game of 2021.", a: 'Jack Black' },
        { q: 'The video games Inscryption, FNaF World and Immortality have this theme in common.', a: 'Breaking the fourth wall' },
      ] },
      { name: 'Fantasyland', questions: [
        { q: "This is Lilli's most played D&D race by far.", a: 'Human' },
        { q: 'In the anime Dungeon Meshi, the party is made up of a human, an elf, a dwarf and one of these.', a: 'Half-foot' },
        { q: 'This viral Yogscast song begins with “Brothers of the mine rejoice! Swing, swing, swing with me:', a: 'Diggy Diggy Hole' },
        { q: 'This child in Game of Thrones shares a name with a landmark in the world of Concord.', a: 'Rickon' },
      ] },
    ],
  },

  // The quiz. `answer` counts from 1. A right answer is worth 1000 quiz points
  // straight away, falling to 500 as the clock runs out. At the end, `prizes`
  // are the party points for first, second and third.
  quiz: {
    seconds: 20,
    prizes: [3, 2, 1],
    questions: [
      { q: 'Which of these is not a Pokémon?', options: ['Komala', 'Drampa', 'Skwovet', 'Vogelkop'], answer: 4 },
      { q: 'Which of these is not a ride at Disneyland in California?', options: ['Matterhorn Bobsleds', 'Expedition Everest', 'Indiana Jones Adventure', 'Space Mountain'], answer: 2 },
      { q: 'In A Knight of the Seven Kingdoms, Dunk goes by Ser Duncan the ____.', options: ['Bold', 'Brave', 'Tall', 'Short'], answer: 3 },
      { q: 'Barreleye is a creature in which game?', options: ['Slay the Spire', 'Zoominoes', 'Pokémon', 'Darkest Dungeon'], answer: 2 },
      { q: 'What is the MBMBaM segment about fast food trends called?', options: ['Munch Squad', 'Brunch Squad', 'Crunch Squad', 'Lunch Squad'], answer: 1 },
      { q: "Which Kingdom Hearts world is Lilli's favourite?", options: ['Atlantica', 'Hollow Bastion', 'Halloween Town', 'Twilight Town'], answer: 3 },
    ],
  },
};
