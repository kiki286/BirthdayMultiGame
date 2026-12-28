# Lilli's party

Points, The Tourney, Jeopardy, a quiz and the punishment wheel. One small Node program, no packages to install.

| Page | Who uses it |
|---|---|
| `/` | Players' phones: join, points, everyone's scores, bets, quiz answers, punishing people |
| `/tv` | The TV. Made for 16:9, press F11 for full screen |
| `/control` | You, behind a passcode. Best on a laptop |

## How points work

Points are good. Everyone starts on 1, and the most left at the end wins. Right bets earn 1, winning Jeopardy earns the team 3 each, and the quiz podium earns 3, 2 and 1. From their phones, players spend points on making someone else suffer: 1 for a drink, Vow of Service or Toast, 2 for a Potion and 3 for the wheel.

## Putting it online

1. In [Render](https://dashboard.render.com), choose **New > Blueprint** and pick this repository.
2. When it asks for `PASSCODE`, type the passcode you want for the control panel.
3. Press **Deploy Blueprint**. The address it gives you is the one players type.

## On the night

1. Open `/control` first and keep it open. The free plan forgets the game whenever the site restarts, and the control panel puts it back by itself from its own copy.
2. Open `/tv` on the TV and turn off the computer's sleep and screen saver.
3. On the control panel, press the names of anyone **sitting out Jeopardy and the quiz**, such as whoever is running them.
4. Press **Reset all points and games** to clear your test points, and remove test players.

While the TV or control panel is open, the site stays awake. If it has been asleep, the first visit takes about a minute. Don't push changes during the party: each push restarts the site.

## Changing things

Everything editable is in `content.js`: Jeopardy and quiz questions, punishments and their costs, starting points, knights and reasons for points. A Jeopardy question with no `q` is left off the board. One with no `a` shows a star on the control panel.

This repository is public, so anyone who finds it can read the answers in `content.js`. The passcode is never stored here: set it in Render. Pictures in `public/img` belong to their owners.

## On your own computer

`npm start` prints the addresses and passcode. Phones must be on the same Wi-Fi. `npm test` runs the tests.
