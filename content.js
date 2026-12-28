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
  reasons: ['Thumb', 'Temple', 'Poker Face', 'Mickey found', 'Other'],

  // Points are good. Players spend them on making someone else suffer, and
  // the most points left at the end wins.
  startPoints: 1,
  punishments: [
    { name: 'Drink', cost: 1, text: 'Have a drink.' },
    { name: 'Vow of Service', cost: 1, text: 'Serve the birthday person for five minutes, "my liege" included.' },
    { name: 'Toast', cost: 1, text: 'Make a grand toast and speech. Two minutes minimum.' },
    { name: 'Potion', cost: 2, text: 'One mystery shot.' },
  ],

  wheelCost: 3,
  wheel: [
    { name: 'Alchemist', text: 'Three people each choose an ingredient for your drink.', colour: '#f0852d', ink: '#1a120e' },
    { name: 'Double Potion', text: 'Take two of the three mystery shots.', colour: '#6d3f8f', ink: '#ffffff' },
    { name: 'Court Jester', text: 'Tell jokes until someone laughs. A shot for each flop, three at most.', colour: '#cfe23f', ink: '#1a120e' },
    { name: 'Betrayal', text: 'Pick someone to share your fate, then spin again.', colour: '#d2332b', ink: '#ffffff', again: true },
    { name: 'Centre Cup', text: 'Add an ingredient to the centre cup and take a shot.', colour: '#1d8f8a', ink: '#ffffff' },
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

  // Jeopardy. The first question in a category is worth 100, the next 200, up
  // to 500. A question with no `q` is left off the board. One with no `a` can
  // be played, but the control panel warns you there is no answer written.
  jeopardy: {
    winnersGet: 3, // points for everyone on the winning team
    categories: [
      { name: 'Disney Parks', questions: [
        { q: 'EPCOT stands for Experimental Prototype C____ of T____.', a: 'Community of Tomorrow' },
        { q: "The name of Disney's paid skip-the-line system, which replaced the free FastPass.", a: 'Lightning Lane' },
        { q: 'This president became an innovative animatronic that debuted in 1964.', a: 'Abraham Lincoln' },
        { q: 'Superstar Limo began as a high-speed paparazzi chase ride. It was rethemed after the death of this celebrity in 1997.', a: 'Princess Diana' },
        { q: '', a: '' },
      ] },
      { name: 'Lilli Lore', questions: [
        { q: "Lilli's least liked vegetable.", a: '' },
        { q: "Lilli's middle name, also the name of a 1996 film with Mara Wilson and Danny DeVito.", a: 'Matilda' },
        { q: "Lilli's most watched film. Double points for the full title.", a: '' },
        { q: '', a: '' },
        { q: '', a: '' },
      ] },
      { name: 'Video Games', questions: [
        { q: "Lilli's most played game of 2026.", a: '' },
        { q: '', a: '' }, // Yogscast question
        { q: '', a: '' },
        { q: '', a: '' },
        { q: '', a: '' },
      ] },
      { name: 'Fantasyland', questions: [
        { q: "Lilli's most played D&D race.", a: '' },
        { q: '', a: '' }, // LARP question
        { q: '', a: '' },
        { q: '', a: '' },
        { q: '', a: '' },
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
      { q: 'Barreleye is a creature in which game?', options: ['Slay the Spire', 'Zoominoes', 'Pokémon', 'Darkest Dungeon'], answer: 2 },
      { q: 'In A Knight of the Seven Kingdoms, Dunk goes by Ser Duncan the ____.', options: ['Bold', 'Brave', 'Tall', 'Short'], answer: 3 },
      { q: 'Which of these is not a Pokémon?', options: ['Komala', 'Drampa', 'Skwovet', 'Vogelkop'], answer: 4 },
      { q: 'Which of these is not an antidepressant?', options: ['Milotic', 'Vortioxetine', 'Agomelatine', 'Mirtazapine'], answer: 1 },
      { q: 'Which of these is not a ride at Disneyland in California?', options: ['Matterhorn Bobsleds', 'Expedition Everest', 'Indiana Jones Adventure', 'Space Mountain'], answer: 2 },
      { q: "Which Kingdom Hearts world is Lilli's favourite?", options: ['Atlantica', 'Hollow Bastion', 'Halloween Town', 'Twilight Town'], answer: 3 },
    ],
  },
};
