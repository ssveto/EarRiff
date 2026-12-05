# EarRiff Riff Catalogue (Reservoir)

This is a planning reservoir, not a shipping list. Every entry still needs a concrete excerpt, a 7–19-semitone keyboard window (or a flagged exception), phrase chunks of 4–9 notes, accompaniment voicings, a public-domain record, and a phone playtest.

**Shipped starter set (26):** Für Elise, Ode to Joy, Twinkle Twinkle, Mary Had a Little Lamb, London Bridge, Row Row Row Your Boat, Frère Jacques, Beethoven’s Fifth, Minuet in G, Canon in D, Amazing Grace, Korobeiniki, Old MacDonald, Hot Cross Buns, Baa Baa Black Sheep, The Itsy Bitsy Spider, Silent Night, Joy to the World, Deck the Halls, Away in a Manger, Brahms’ Lullaby, All Through the Night, Hush Little Baby, The Blue Danube, Gymnopédie No. 1, and Träumerei. Tiers, categories, collections, and public-domain records live in `src/data/pool.ts`. Current collections: First Contacts, First Christmas, Classical Cornerstones, Lullabies for Late Nights, Hymns & Folk, and 90-Second Wins. The in-app MIDI importer can turn a local `.mid` file into a draft riff, but imported files still need the same excerpt, range, phrase, and copyright checks before they belong in the shipped pool.

**Fit key**

- **Fits** — likely workable in a 7–19-semitone window as a short excerpt.
- **Excerpt** — needs a carefully chosen 8–16-note slice.
- **Compound** — 6/8 or other compound meter; defer until the schema/validator supports it.
- **Range** — wider than 19 semitones; needs transposition, an excerpt, or a wider-window mode.
- **Free time** — needs a tempo map or an explicit simplification.
- **Technique** — better as a pattern/arpeggio hunt than a pure melody hunt.

The catalogue is organised by genre/mood on purpose. Users browse by intent ("I want a Christmas carol") rather than by tier. Campaign tiers live in `PLAN.md`.

---

## 🏛️ Classical (Baroque, Classical, Romantic, Impressionist)

| Piece / Melody | Composer | Era | Key & Approx. Range | Why It Works for EarRiff | Fit |
|---|---|---|---|---|---|
| **Moonlight Sonata (Mvt. 1 opening)** | Beethoven | Classical | C♯ minor, C♯4–G♯4 (fits in ~6 semitones) | Slow, arpeggiated, utterly recognizable. A perfect "slow burn" hunt. | Fits |
| **Clair de Lune (opening)** | Debussy | Impressionist | D♭ major, D♭4–A♭4 | Iconic, floating melody. Great Tier 3/4 due to subtle chromaticism. | Excerpt |
| **The Swan (Le Cygne)** | Saint-Saëns | Romantic | G major, G4–D5 | Lyrical, legato line. Excellent for a "slow melody" tier. | Fits |
| **Gymnopédie No. 1 (melody)** | Satie | Impressionist | D major, F♯4–D5 | Sparse, haunting, and incredibly recognizable. The harmony is famous, but the melody alone works. | Excerpt |
| **Prelude in C Major (BWV 846)** | J.S. Bach | Baroque | C major, C4–C5 | Pure arpeggios. A great "pattern recognition" hunt rather than a pure melodic one. | Technique |
| **Toccata and Fugue in D Minor (opening)** | J.S. Bach | Baroque | D minor, A4–D5 | Dramatic, iconic, but only a few notes. Good as a boss level or a dramatic warm-up. | Free time |
| **Symphony No. 40 (opening)** | Mozart | Classical | G minor, B♭4–G5 | The chromatic descent (E♭–D–D♭–C) is a perfect half-step workout. Already recommended for the campaign. | Fits/Excerpt |
| **Piano Sonata No. 8 "Pathétique" (Mvt. 2)** | Beethoven | Classical | A♭ major, A♭4–E♭5 | Slow, singing melody. Great for "Lullabies & Slow Melodies". | Fits |
| **Nocturne Op. 9 No. 2 (melody)** | Chopin | Romantic | E♭ major, B♭4–G5 | Bel canto melody over arpeggios. Teaches expressive phrasing. | Excerpt |
| **Rondo alla Turca (main theme)** | Mozart | Classical | A minor, A4–C5 | Fast, percussive, instantly recognizable. Already on the campaign list. | Fits |
| **Träumerei (Dreaming)** | Schumann | Romantic | F major, C4–F5 | Gentle, stepwise, one of the most famous short piano pieces ever written. | Fits |
| **La fille aux cheveux de lin** | Debussy | Impressionist | G♭ major, D♭4–A♭5 | Exquisite, slow, recognizable. A great Impressionist entry beyond Clair de Lune. | Excerpt |
| **Waltz in B Minor, Op. 69 No. 2** | Chopin | Romantic | B minor, B3–F♯5 | A real Chopin waltz that is famous, compact, and has a clear melodic hook. | Excerpt |
| **The Maiden's Wish (arr. Liszt)** | Chopin / Liszt | Romantic | B♭ major, B♭4–G5 | A sparkling transcription of a Chopin song. Very recognizable. | Excerpt |
| **Divertimento in C Major (theme)** | Haydn | Classical | C major, C4–C5 | Bright, cheerful, classical-era clarity. Perfect early-tier material. | Fits |

**Copyright trap:** Ravel (d. 1937) and Stravinsky (d. 1971) need care. Stravinsky is not PD in life+70 until 2041. Shostakovich (d. 1975) and Prokofiev (d. 1953) are not PD. Stick to composers who died before ~1955, and verify the specific work's publication status.

---

## 🌍 Folk & Traditional (by region)

This is the richest vein for recognizable, simple melodies. Most are PD worldwide as traditional melodies.

### Irish / Celtic

- **Danny Boy (Londonderry Air)** — iconic, slow, beautiful. Perfect Tier 2. **Fits.**
- **The Irish Washerwoman** — fast, joyful jig. A great 6/8 piece for later. **Compound.**
- **She Moved Through the Fair** — haunting, modal, recognizable. **Fits/Excerpt.**
- **The Minstrel Boy** — classic Irish patriotic air. **Fits.**

### Russian / Eastern European

- **Korobeiniki (Tetris Theme)** — high-energy, universally recognized. **Fits/Excerpt.**
- **Kalinka** — fast, accelerating; a later "speed trial". **Excerpt.**
- **The Song of the Volga Boatmen** — slow, powerful, instantly recognizable. **Fits.**
- **Dark Eyes (Ochi Chernye)** — famous Russian romance with a strong hook. **Excerpt/Range.**

### American

- **Amazing Grace** — essential; slow and pentatonic. **Fits.**
- **When the Saints Go Marching In** — joyful, simple, universally known. **Fits.**
- **Oh! Susanna** — Stephen Foster (PD). Classic American minstrel melody. **Fits.**
- **Camptown Races** — another Foster classic; short and punchy. **Fits.**
- **Home on the Range** — beautiful, slow, simple. **Fits.**
- **Auld Lang Syne** — universally recognized, especially at New Year's. **Fits.**

### French

- **Au Clair de la Lune** — perfect tutorial material. **Fits.**
- **Frère Jacques** — perfect first-rounder. **Fits.**
- **Sur le Pont d'Avignon** — simple, repetitive children's song. **Fits.**
- **Alouette** — fast, silly, very recognizable. **Fits/Excerpt.**

### Italian

- **Santa Lucia** — beautiful Neapolitan song, slow and lyrical. **Fits.**
- **Funiculì, Funiculà** — energetic, iconic showstopper. **Excerpt/Range.**
- **Bella Ciao** — perfect minor-key folk hook. **Fits.**

### Other notable traditions

- **Greensleeves (English)** — already on the campaign list; 6/8, so defer until compound meter. **Compound.**
- **Scarborough Fair (English)** — haunting, modal, very recognizable. **Fits.**
- **La Cucaracha (Mexican)** — fun, simple, universally known. **Fits.**
- **Waltzing Matilda (Australian)** — unofficial Australian anthem; great for a "national songs" category. **Fits.**

---

## ⛪ Hymns & Spirituals

These are almost all PD and tend to be slow, stepwise, and singable — ideal for beginners.

| Hymn / Spiritual | Composer / Source | Why It Works | Fit |
|---|---|---|---|
| **Amazing Grace** | John Newton (PD) | The quintessential PD hymn. Slow, pentatonic, universally known. | Fits |
| **Swing Low, Sweet Chariot** | Wallace Willis (PD) | Famous spiritual with a simple, repeating contour. | Fits |
| **Were You There?** | Traditional Spiritual | Slow, minor-key, deeply expressive. | Fits |
| **Deep River** | Traditional Spiritual | Beautiful, flowing melody. | Fits |
| **Nobody Knows the Trouble I've Seen** | Traditional Spiritual | Classic, recognizable spiritual. | Fits |
| **Go Tell It on the Mountain** | Traditional Spiritual | Energetic and joyful; also works as Christmas. | Fits |
| **This Little Light of Mine** | Traditional Spiritual | Simple, repetitive, perfect for children/beginner tags. | Fits |
| **He's Got the Whole World in His Hands** | Traditional Spiritual | Simple, repetitive, universally known. | Fits |
| **Adeste Fideles (O Come, All Ye Faithful)** | John Francis Wade (PD) | Hymn that doubles as a Christmas carol; majestic and recognizable. | Fits |
| **Ave Maria** | Schubert (PD) | Perfect "slow melody" entry; beautiful and recognizable. | Excerpt/Range |
| **Ave Maria** | Bach/Gounod (PD) | The other famous Ave Maria; Gounod's melody over Bach's Prelude. Also PD. | Excerpt |

**Tip:** Hymns overlap heavily with **Lullabies & Slow Melodies**; categories can overlap.

---

## 🎄 Christmas & Holiday

Almost all traditional carols are PD. This is one of the easiest categories to populate legally.

| Carol / Holiday Song | Why It's Great for EarRiff | Fit |
|---|---|---|
| **Silent Night** | Slow, stepwise, universally known. Perfect Tier 1/2. | Fits |
| **Joy to the World** | Bright major-key melody based on a Handel theme. Very recognizable. | Fits |
| **Deck the Halls** | Fast, repetitive, fun. Great "speed" entry. | Fits |
| **The First Noel** | Beautiful, slow, stepwise. | Fits |
| **Away in a Manger** | Simple, short, perfect for beginners. | Fits |
| **O Come, All Ye Faithful** | Majestic and universally known. | Fits |
| **O Holy Night** | Dramatic, wide range, famous high note. A later boss. | Range/Excerpt |
| **Good King Wenceslas** | Simple story-telling carol with a clear melodic arc. | Fits |
| **We Wish You a Merry Christmas** | Short, repetitive, universally known. | Fits |
| **Coventry Carol** | Haunting minor-key carol; great "minor mode" entry. | Fits |
| **Carol of the Bells** | Fast, rhythmic, instantly recognizable. Great Tier 4/5 rhythm challenge. | Excerpt |
| **Angels We Have Heard on High** | Famous "Gloria" refrain with a big leap. Great interval hunt. | Fits/Excerpt |
| **God Rest Ye Merry, Gentlemen** | Minor-key carol with a driving rhythm. | Fits |
| **It Came Upon the Midnight Clear** | Gentle, flowing melody. | Fits |

**Trap:** Avoid modern carols such as "Mary, Did You Know?" or "All I Want for Christmas Is You" — still under copyright. Stick to traditional carols.

---

## 🏳️ National Anthems & Patriotic Songs

Universally recognizable and almost all PD, though each one's national status should be checked.

| Anthem / Patriotic Song | Country / Origin | Notes | Fit |
|---|---|---|---|
| **The Star-Spangled Banner** | USA | Iconic, but wide range (an octave and a half). A later challenge. | Range/Excerpt |
| **God Save the King/Queen** | UK | Quintessential anthem; simple, stepwise, recognizable. | Fits |
| **La Marseillaise** | France | Dramatic, energetic, universally known. | Excerpt |
| **The Battle Hymn of the Republic** | USA | Powerful marching anthem. Great for patriotic. | Fits/Excerpt |
| **Rule, Britannia!** | UK | Bold, majestic melody. | Excerpt |
| **O Canada** | Canada | Beautiful, stepwise, very recognizable. | Fits/Excerpt |
| **Waltzing Matilda** | Australia | Unofficial anthem; doubles as folk. | Fits |
| **America the Beautiful** | USA | Gorgeous, singable, PD. | Fits |
| **Columbia, the Gem of the Ocean** | USA | Classic 19th-century patriotic song. | Fits/Excerpt |
| **Dixie** | USA (Confederate) | Highly recognizable melody. Be aware of historical context; frame as a historical American song, not a political statement. | Fits |

**Tip:** The melody is what matters. A national anthem is a perfect test of "can you hear the contour of a song you've known your whole life?"

---

## 🎹 Early Jazz & Ragtime (Pre-1928 Only)

A small but rich category. **Scott Joplin** (d. 1917) is the safe king here.

| Rag / Early Jazz Piece | Composer | Why It Works | Fit |
|---|---|---|---|
| **The Entertainer (main theme)** | Scott Joplin | Already on the campaign list. The most famous ragtime melody. | Fits/Excerpt |
| **Maple Leaf Rag (main theme)** | Scott Joplin | Syncopated, energetic, instantly recognizable. | Excerpt |
| **Solace (A Mexican Serenade)** | Scott Joplin | Slow, beautiful, less frantic. Great "slow melody". | Excerpt |
| **Bethena (A Concert Waltz)** | Scott Joplin | Ragtime waltz; beautiful change of pace. | Excerpt |
| **Pleasant Moments** | Scott Joplin | Charming ragtime waltz, accessible. | Excerpt |
| **Peacherine Rag** | Scott Joplin | Classic, upbeat rag. | Excerpt |
| **Original Rags** | Scott Joplin | One of Joplin's earliest published rags. | Excerpt |
| **The Easy Winners** | Scott Joplin | Bright, joyful rag. | Excerpt |
| **Elite Syncopations** | Scott Joplin | Great example of Joplin's syncopated style. | Excerpt |
| **Fig Leaf Rag** | Scott Joplin | Lesser-known but excellent rag. | Excerpt |

**Trap:** Be careful with "early jazz" that is not Joplin. The Original Dixieland Jass Band's 1917 recordings may be PD as sound recordings in some jurisdictions, but the compositions may still be protected. Stick to Joplin. Any rag published after 1927 is not PD in the US.

---

## 🎭 Opera & Operetta Excerpts

Focus on melodies that escaped the opera house and became part of popular culture.

| Excerpt / Melody | Composer / Opera | Why It Works | Fit |
|---|---|---|---|
| **Habanera** | Bizet / Carmen | Already on the campaign list. The ultimate operatic earworm. | Fits |
| **Toreador Song** | Bizet / Carmen | Bold, march-like, universally recognized. | Excerpt |
| **Brindisi (Libiamo)** | Verdi / La Traviata | Famous drinking song. Joyful and energetic. | Excerpt |
| **La donna è mobile** | Verdi / Rigoletto | Bright, catchy, very recognizable. | Fits |
| **Nessun Dorma** | Puccini / Turandot | Iconic boss-level melody. Puccini died 1924; PD in life+70, but verify local/US status. | Excerpt/Range |
| **O Mio Babbino Caro** | Puccini / Gianni Schicchi | Beautiful, slow, famous. PD in life+70; verify. | Excerpt |
| **The Ride of the Valkyries** | Wagner / Die Walküre | Iconic, dramatic, instantly recognizable. | Excerpt |
| **The Marriage of Figaro (Overture)** | Mozart | Brilliant, fast, famous operatic theme. | Excerpt |
| **The Magic Flute (Overture)** | Mozart | Another iconic Mozart overture. | Excerpt |
| **William Tell Overture (Finale)** | Rossini | Already on the campaign list. The "Lone Ranger" theme. | Excerpt |
| **The Barber of Seville (Overture)** | Rossini | Famous, fast, fun overture. | Excerpt |
| **Light Cavalry Overture** | Suppé | Rousing, galloping overture. Great "speed" tier. | Excerpt |
| **Die Fledermaus (Overture)** | Johann Strauss II | Sparkling, waltz-filled operetta overture. | Excerpt |

**Trap:** Puccini (d. 1924) is PD in life+70 jurisdictions but double-check local rules. Richard Strauss (d. 1949) is PD in life+70 countries, but not yet in the US for all works. When in doubt, stick to composers who died before 1920.

---

## 🩰 Ballet Excerpts

Tchaikovsky is the best friend here. His ballets are packed with iconic melodies.

| Ballet Excerpt | Composer / Ballet | Why It Works | Fit |
|---|---|---|---|
| **Swan Lake (Main Theme)** | Tchaikovsky / Swan Lake | Already on the campaign list. Sweeping and dramatic. | Excerpt |
| **Dance of the Sugar Plum Fairy** | Tchaikovsky / The Nutcracker | Already on the campaign list. A great chromatic workout. | Excerpt |
| **Dance of the Reed Flutes** | Tchaikovsky / The Nutcracker | Bright, syncopated, iconic. | Excerpt |
| **Trepak (Russian Dance)** | Tchaikovsky / The Nutcracker | Fast, energetic, perfect 2/4 showstopper. | Excerpt |
| **Waltz of the Flowers** | Tchaikovsky / The Nutcracker | Gorgeous, flowing waltz. Great "slow melody". | Excerpt |
| **March (from The Nutcracker)** | Tchaikovsky / The Nutcracker | Simple, march-like, great for beginners. | Fits |
| **Pizzicato (from Sylvia)** | Delibes / Sylvia | Delicate, plucked melody. Very recognizable. | Excerpt |
| **Czardas (from Coppélia)** | Delibes / Coppélia | Fiery, fast Hungarian dance. | Excerpt |
| **Farandole (from L'Arlésienne)** | Bizet / L'Arlésienne | Rousing, march-like finale. Great showstopper. | Excerpt |
| **Dance of the Hours** | Ponchielli / La Gioconda | Famous, slow, grand ballet melody. | Excerpt |
| **Bacchanale (from Samson and Delilah)** | Saint-Saëns / Samson and Delilah | Wild, exotic, energetic dance. | Excerpt |

**Trap:** Stravinsky's ballets (The Firebird, Petrushka, The Rite of Spring) are **not** public domain — he died in 1971. Prokofiev's ballets (Romeo and Juliet, Cinderella) are also not PD (d. 1953). Copland's ballets (Billy the Kid, Rodeo) are not PD. Stick to Tchaikovsky, Delibes, and the 19th-century French/Russian tradition.

---

## 💃 Dance Forms (Waltz, Mazurka, Polka, Tango)

A "learn the groove" category: the point is to internalize a rhythmic feel, not just a melody.

| Dance Form | Example Piece | Why It Works | Fit |
|---|---|---|---|
| **Waltz (3/4)** | **The Blue Danube** — Johann Strauss II | The most famous waltz ever written. PD. Perfect "groove" entry. | Excerpt |
| **Waltz (3/4)** | **Waltz in A Minor, B. 150** — Chopin | Short, simple, beautiful. Great for a beginner. | Fits |
| **Waltz (3/4)** | **Waltz in B Minor, Op. 69 No. 2** — Chopin | Slightly more advanced but still recognizable. | Excerpt |
| **Mazurka** | **Mazurka in F Major, Op. 68 No. 3** — Chopin | Short, charming; teaches accent on beat 2 or 3. | Fits/Excerpt |
| **Mazurka** | **Mazurka in G Minor, Op. 67 No. 2** — Chopin | Melancholic but beautiful. | Excerpt |
| **Polka** | **Pizzicato Polka** — Johann Strauss II | Bright, bouncy, very recognizable. | Excerpt |
| **Polka** | **Tritsch-Tratsch-Polka** — Johann Strauss II | Fast, fun, famous. Great "speed" entry. | Excerpt |
| **Tango** | **El Choclo** — Ángel Villoldo | One of the most famous tangos ever written. PD. | Excerpt |
| **Tango** | **La Cumparsita** — Gerardo Matos Rodríguez | Most famous tango. Composed 1916; check copyright carefully — famous lyrics are later. Melody likely PD. | Excerpt |
| **Tarantella** | **Tarantella Napoletana** — Traditional | Fast, whirling Italian dance. Great "speed" tier. | Excerpt |
| **Habanera** | **Habanera from Carmen** — Bizet | Already on the campaign list. Perfect slow, sultry groove. | Fits |

**Tip:** Dance forms are a fantastic way to teach rhythm alongside pitch. A waltz feels different from a polka, and the player learns that the same notes can groove differently.

---

## 🧒 Children's Songs & Nursery Rhymes

The easiest PD entries of all. These are the **pre-Tier 1** material.

| Song | Why It's Perfect for EarRiff | Fit |
|---|---|---|
| **Twinkle, Twinkle, Little Star** | Absolute classic. Five notes, stepwise, universally known. | Fits |
| **Mary Had a Little Lamb** | Three notes (E–D–C). The simplest possible tutorial. | Fits |
| **Hot Cross Buns** | Three notes (B–A–G). Even simpler than Mary Had a Little Lamb. | Fits |
| **London Bridge is Falling Down** | Simple, repetitive, universally known. | Fits |
| **Three Blind Mice** | Classic, easy, recognizable. | Fits |
| **Hey Diddle Diddle** | Fun, short nursery rhyme. | Fits |
| **Baa, Baa, Black Sheep** | Simple, repeating melody. | Fits |
| **Humpty Dumpty** | Short and sweet. | Fits |
| **Little Miss Muffet** | Classic nursery rhyme. | Fits |
| **Sing a Song of Sixpence** | More complex but still recognizable. | Fits/Excerpt |
| **The Itsy Bitsy Spider** | Universally known with a clear melodic arc. | Fits |
| **Old MacDonald Had a Farm** | Repetitive and fun. Great sing-along entry. | Fits |
| **Row, Row, Row Your Boat** | Simple, round-like melody. Perfect for beginners. | Fits |

**Tip:** Before a player tackles Ode to Joy, they should be able to hunt Mary Had a Little Lamb. That builds confidence.

---

## 🌙 Lullabies & Slow Melodies

A mood category, not a genre. Any slow, gentle, beautiful melody fits.

| Lullaby / Slow Melody | Composer / Source | Why It Works | Fit |
|---|---|---|---|
| **Brahms' Lullaby (Wiegenlied)** | Johannes Brahms | Already on the campaign list. The quintessential lullaby. | Fits |
| **Hush, Little Baby** | Traditional American | Simple, repetitive, beautiful. | Fits |
| **All Through the Night (Ar Hyd y Nos)** | Traditional Welsh | Gorgeous, flowing lullaby. | Fits |
| **Rock-a-Bye Baby** | Traditional | Classic, simple, recognizable. | Fits |
| **Lavender's Blue** | Traditional English | Beautiful, modal, very recognizable. | Fits |
| **Suo-Gân** | Traditional Welsh | Tender, beautiful lullaby. | Fits |
| **Ave Maria** | Schubert | Perfect slow, sacred melody. | Excerpt/Range |
| **The Swan (Le Cygne)** | Saint-Saëns | Lyrical, slow, famous cello melody. | Fits |
| **Clair de Lune** | Debussy | Slow, impressionistic, iconic. | Excerpt |
| **Gymnopédie No. 1** | Satie | Sparse, slow, haunting. | Excerpt |

**Tip:** This category is ideal for a "slow melody" tier: the player can take their time, and hints feel more forgiving at slow tempi.

---

## 🎼 Etudes & Finger Exercises

The most technical category. The melodies are less famous, but the patterns are the point. Use these for a "technique" or "daily practice" mode.

| Etude / Exercise | Composer | Why It Works | Fit |
|---|---|---|---|
| **Étude Op. 10 No. 3 (Tristesse)** | Chopin | Middle section is a famous, beautiful melody; outer sections are a finger workout. | Excerpt/Technique |
| **Étude Op. 10 No. 12 (Revolutionary)** | Chopin | Dramatic, fast, great boss-level left-hand workout. | Excerpt/Technique |
| **Étude Op. 25 No. 9 (Butterfly)** | Chopin | Light, fast, charming. | Excerpt/Technique |
| **The Art of Finger Dexterity, Op. 740** | Czerny | Huge collection of short, focused exercises. Perfect for "daily exercise". | Technique |
| **School of Velocity, Op. 299** | Czerny | Classic collection of studies. | Technique |
| **Hanon: The Virtuoso Pianist (No. 1–20)** | Hanon | Most famous finger exercises in piano pedagogy. Simple, repetitive patterns. PD. | Technique |
| **Prelude in C Major (BWV 846)** | J.S. Bach | Arpeggio study that is also beautiful. | Technique |
| **Invention No. 1 in C Major** | J.S. Bach | Two-part invention. Great counterpoint challenge. | Excerpt/Technique |
| **Invention No. 8 in F Major** | J.S. Bach | Another great invention. | Excerpt/Technique |
| **The Wild Horseman** | Schumann | Short, energetic piece from Album for the Young. | Fits |
| **Melody (from Album for the Young)** | Schumann | Simple, beautiful; great for a beginner. | Fits |
| **Soldier's March** | Schumann | March-like piece from Album for the Young. | Fits |

**Tip:** Etudes are best used as **pattern hunts** rather than melody hunts. Add a `technique` tag and describe the shape ("ascending arpeggio", "chromatic turn") instead of pretending the player will recognize the tune.

---

## 💎 Curation and copyright notes

This reservoir contains well over 100 pieces across 12 genres. The app's strength is **curation**, not volume. A user does not want 100 random riffs; they want "the 10 best Christmas carols to learn by ear" or "the 5 easiest Chopin melodies."

### Publish curated collections of 8–12 pieces

- *First Christmas: 10 Carols for Beginners*
- *Chopin's Greatest Melodies (That You Can Actually Play)*
- *Ragtime Basics: 8 Joplin Rags*
- *Opera's Greatest Hits: 10 Arias You Already Know*
- *Lullabies for Late Nights*
- *Dance Grooves: Waltz, Polka, Tango*

Collections make the pool feel magazine-like: curated, intentional, and easy to browse. They also make quality control tractable, because you review collections rather than an endless stream of submissions.

### Copyright verification checklist

- Verify the **composition**, not a recording or arrangement.
- Record composer death date, first publication date, source score link, and jurisdiction basis.
- Be conservative with Stravinsky (d. 1971), Prokofiev (d. 1953), Shostakovich (d. 1975), Copland (d. 1990).
- Verify Ravel (d. 1937), Puccini (d. 1924), and Richard Strauss (d. 1949) per work and jurisdiction.
- Use only pre-1928 ragtime for US PD; prefer Joplin.
- Avoid modern carols and pop songs entirely.
- "Happy Birthday" is PD in the US after the 2016 ruling; record the basis. If in doubt, use the "Good Morning to All" melody.
- Do not use copyrighted transcriptions or arrangements as the source.

### Before a riff enters the pool

- [ ] Recognizable 8–16-note excerpt chosen.
- [ ] Canonical JSON validates.
- [ ] 7–19-semitone window, or a documented exception.
- [ ] Phrases are 4–9 notes each.
- [ ] Accompaniment chord symbols and voicings agree.
- [ ] Public-domain record and source added.
- [ ] Categories, tier, tags, `oneOctaveFriendly` added.
- [ ] Phone landscape playtest: touch feel, hint legibility, summary layout.
- [ ] Seeded into a curated collection rather than dumped into a raw list.
