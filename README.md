# Eonova: mobile app

The mobile side of Eonova (study, interview prep and job search), for phones and tablets. One static page, installed to the home screen.
It holds no keys and no data: on first launch it asks for a Supabase project URL and publishable key, then a login,
and keeps them on the phone. All data access is checked by Supabase against that login.

If you turn on encryption on the PC, your notes, stories, projects, interview logs, outreach and offers are sealed
(AES-256-GCM) before they reach Supabase. The phone asks for your passphrase once and keeps only the key made from it;
the passphrase is never sent anywhere.

The study search index and the topic-quiz questions ship with the app (curriculum only, nothing of yours), so search
and quizzes work offline.

Version 1.3.0.

Game icons (skill tree and Hero): [game-icons.net](https://game-icons.net), by Lorc, Delapouite, Skoll, HeavenlyDog,
Seregacthtuf, Caro Asercion, Sbed, Carl Olsen, Cathelineau, Lucas and Willdabeast, under
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) (shown in the app too).
Sound effects: Kenney ("50 RPG sound effects", "Interface Sounds") and StarNinjas ("20 Sword Sound Effects"), from OpenGameArt, CC0 (public
domain); see sfx/README.txt.
Some JavaScript quiz questions are adapted from [javascript-questions](https://github.com/lydiahallie/javascript-questions)
by Lydia Hallie, MIT licence (licenses/javascript-questions-MIT.txt).
