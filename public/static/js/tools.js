// Tools page: the breathing pacer, the grounding cards and the pop-ups.

(function () {
    const $ = (id) => document.getElementById(id);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ---- Breathing: the shape grows, holds and settles ----
    const BREATH = [
        { word: 'Breathe in', size: 1.12, seconds: 4 },
        { word: 'Hold', size: 1.12, seconds: 4 },
        { word: 'Breathe out', size: 0.72, seconds: 6 }
    ];
    const ROUNDS = 13; // 13 breaths of 14 seconds is about three minutes
    const shape = window.MoodLensShape.live($('paceShape'),
        { energy_level: 'moderate', thoughts: 'flowing', physical: 'relaxed', feeling_like: 'laughing' },
        { follow: $('breathe') });
    let timer = 0;
    let breathing = false;

    function resize(size, seconds) {
        if (still) return;
        $('paceShape').style.transitionDuration = `${seconds}s`;
        $('paceShape').style.transform = `scale(${size})`;
    }

    function stop(word) {
        breathing = false;
        clearTimeout(timer);
        $('breatheButton').textContent = 'Start breathing';
        $('paceWord').textContent = word;
        resize(0.72, 0.8);
    }

    function beat(i) {
        if (i === ROUNDS * BREATH.length) return stop('Done');
        const { word, size, seconds } = BREATH[i % BREATH.length];
        $('paceWord').textContent = word;
        resize(size, seconds);
        timer = setTimeout(() => beat(i + 1), seconds * 1000);
    }

    $('breatheButton').addEventListener('click', () => {
        if (breathing) return stop('Ready');
        breathing = true;
        $('breatheButton').textContent = 'Stop';
        shape.pulse(1);
        beat(0);
    });

    // ---- Grounding ----
    $('ground').addEventListener('click', (event) => {
        const card = event.target.closest('button');
        if (!card) return;
        card.setAttribute('aria-pressed', String(card.getAttribute('aria-pressed') !== 'true'));
        const left = $('ground').querySelectorAll('[aria-pressed="false"]').length;
        $('groundDone').textContent = left ? '' : 'Take one deep breath. You’re here.';
    });

    // ---- Pop-ups ----
    // Quick resets are followed along, one step at a time. Learn asks one question
    // and answers with one thing. Every claim keeps a source someone has opened.
    const GUIDES = {
        scan: {
            name: 'Body scan', minutes: 2, seconds: 20, figure: true,
            title: 'Notice each part of your body',
            lead: 'Sit or lie down. There’s nothing to fix. It moves on by itself, so you can look away.',
            steps: [
                { part: 'head', title: 'Your face', text: 'Let your forehead go smooth. Unclench your jaw.' },
                { part: 'shoulders', title: 'Shoulders and arms', text: 'Let them drop. Let your hands go loose.' },
                { part: 'chest', title: 'Your chest', text: 'Feel it rise and fall. Don’t change your breath.' },
                { part: 'stomach', title: 'Your stomach', text: 'If you’re holding it in, let it go soft.' },
                { part: 'legs', title: 'Your legs', text: 'Feel how heavy they are. Let the seat or bed hold them.' },
                { part: 'feet', title: 'Your feet', text: 'Wiggle your toes, then let them rest.' }
            ],
            done: 'Notice if any part feels different now. It’s fine if nothing does.'
        },
        move: {
            name: 'Gentle movement', minutes: 2, seconds: 20, figure: true,
            title: 'Move along with the figure',
            lead: 'Five easy moves, standing up. Go slowly, and skip anything that hurts.',
            steps: [
                { title: 'Lift and drop', text: 'Lift your shoulders to your ears. Then let them fall.', poses: [{ lift: -13 }, {}] },
                { title: 'Tip your head', text: 'Ear toward one shoulder, then the other.', poses: [{ head: -24 }, { head: 24 }] },
                { title: 'Reach up', text: 'Stretch both arms over your head. Then lower them.', poses: [{ arm: 168 }, {}] },
                { title: 'Lean to the side', text: 'Arms up. Lean one way, then the other.', poses: [{ arm: 168, lean: -13 }, { arm: 168, lean: 13 }] },
                { title: 'Walk in place', text: 'Lift one foot, then the other.', beat: 700, poses: [{ left: -26, arm: 10 }, { right: -26, arm: 10 }] }
            ],
            done: 'Sit back down when you’re ready.',
            why: 'Physical activity lowers anxiety and stress.',
            source: ['Singh et al. 2023', 'https://doi.org/10.1136/bjsports-2022-106195']
        },
        quiet: {
            name: 'Mindfulness', minutes: 1, seconds: 15,
            title: 'Take one quiet minute',
            lead: 'Four small things to notice. It moves on by itself.',
            steps: [
                { title: 'Feel the ground', text: 'Notice where your body meets the chair or the floor.' },
                { title: 'Notice your breath', text: 'In and out. You don’t need to change it.' },
                { title: 'Listen', text: 'What’s the farthest sound you can hear?' },
                { title: 'Come back', text: 'Your mind will wander. When it does, go back to your breath.' }
            ],
            done: 'That was one minute of paying attention.',
            why: 'Practicing this kind of attention, called mindfulness, has helped people in many well-run studies.',
            source: ['Creswell 2017', 'https://doi.org/10.1146/annurev-psych-042716-051139']
        },
        journal: {
            name: 'Journaling prompts',
            lead: 'Write on paper or in your notes app. Nobody else will read it, so spelling doesn’t matter.',
            prompts: [
                ['What’s taking up the most space in your head?', 'racing'],
                ['What happened right before you started feeling this way?', 'foggy'],
                ['What do you need right now that you’re not getting?', 'stuck'],
                ['What would you tell a friend who felt like this?', 'flowing'],
                ['What do you wish someone understood about today?', 'foggy'],
                ['What are you putting off, and what makes it hard?', 'stuck'],
                ['What went better than you expected this week?', 'flowing']
            ],
            why: 'Across 146 studies, writing about hard feelings helped a little on average.',
            source: ['Frattaroli 2006', 'https://doi.org/10.1037/0033-2909.132.6.823']
        },
        emotions: {
            name: 'Understanding emotions', title: 'Every feeling is telling you something',
            lead: 'Pick one to see what it might be.', again: 'Pick another feeling',
            options: [
                { label: 'Anxious', mood: 'pink', look: { energy_level: 'high', thoughts: 'racing', physical: 'tense' }, title: 'It’s getting you ready', steps: ['It looks out for what could go wrong, so you can act early.', 'Ask yourself: “What am I getting ready for?”'], why: 'Anxiety helps people respond quickly to prevent or avoid a danger.', source: 'lench' },
                { label: 'Frustrated', mood: 'red', look: { energy_level: 'high', thoughts: 'stuck', physical: 'tense', feeling_like: 'screaming' }, title: 'Something is in your way', steps: ['It gives you a push to get past it.', 'Ask yourself: “What’s blocking me?”'], why: 'Anger motivates people to overcome what stands between them and a goal.', source: 'lench' },
                { label: 'Sad', mood: 'blue', look: { energy_level: 'low', thoughts: 'flowing', physical: 'heavy', feeling_like: 'crying' }, title: 'Something mattered to you', steps: ['It can help you recover when things don’t work out.', 'Ask yourself: “What did I lose or miss out on?”'], why: 'Sadness helps people recover from failure.', source: 'lench' },
                { label: 'Bored', mood: 'grey', look: { energy_level: 'low', physical: 'neutral', feeling_like: 'nothing' }, title: 'You’re ready for something else', steps: ['It nudges you to look around and try things.', 'Ask yourself: “What would I rather be doing?”'], why: 'Boredom nudges people out of where they are, to explore and create.', source: 'lench' },
                { label: 'Happy', mood: 'yellow', look: { energy_level: 'high', thoughts: 'flowing', physical: 'relaxed', feeling_like: 'laughing' }, title: 'This is worth more of your time', steps: ['It makes you want to play, try things and be with people.', 'Ask yourself: “Who can I share this with?”'], why: 'Joy creates an urge to play and be creative, and playing together builds lasting bonds.', source: ['Fredrickson 2001', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3122271'] }
            ]
        },
        stress: {
            name: 'Managing stress', title: 'What’s the stress about?',
            lead: 'Pick the closest one to get one thing to try.', again: 'Pick another', mood: 'plum',
            options: [
                { label: 'I have too much to do', look: { energy_level: 'high', thoughts: 'racing' }, title: 'Get every task out of your head', steps: ['Write down everything you have to do.', 'Give each task a day.', 'Next to each one, write the first step.'], why: 'In one set of studies, unfinished tasks kept popping into people’s minds until they made a specific plan for them.', source: ['Masicampo & Baumeister 2011', 'https://doi.org/10.1037/a0024192'] },
                { label: 'I can’t get started', look: { energy_level: 'low', thoughts: 'stuck', physical: 'heavy' }, title: 'Pick a step so small it feels silly', steps: ['Think of the tiniest way to start.', 'Tie it to a moment: “When I sit up, I’ll open the file.”'], why: 'Plans with a clear “when” helped people get started, across 94 tests.', source: ['Gollwitzer & Sheeran 2006', 'https://doi.org/10.1016/S0065-2601(06)38002-1'] },
                { label: 'I can’t stop worrying', look: { energy_level: 'high', thoughts: 'foggy', physical: 'tense' }, title: 'Save your worries for a set time', steps: ['Pick 30 minutes later today. That’s your worry time.', 'If a worry comes up before then, write it down and go back to what you were doing.', 'At your worry time, go through the list.'], why: 'People who worried a lot had less daily worry after four weeks of limiting when and where they worried.', source: ['Borkovec et al. 1983', 'https://doi.org/10.1016/0005-7967(83)90206-1'] },
                { label: 'My body feels tense', look: { energy_level: 'moderate', physical: 'tense' }, title: 'Breathe slowly for 5 minutes', steps: ['Breathe in through your nose, then take one more short breath in.', 'Breathe out once, slowly, for longer than you breathed in.', 'Keep going for 5 minutes.'], why: 'Five minutes a day of slow breathing with long exhales improved mood in a month-long study.', source: ['Balban et al. 2023', 'https://doi.org/10.1016/j.xcrm.2022.100895'] }
            ]
        },
        care: {
            name: 'Self-care basics', title: 'What have you been missing?',
            lead: 'Pick one to get something small you can do today.', again: 'Pick another', mood: 'yellow',
            options: [
                { label: 'Rest', look: { energy_level: 'low', feeling_like: 'resting' }, title: 'Go to bed on time tonight', steps: ['Pick a bedtime, close to when you usually go to bed.', 'When it’s time, put your phone down and go.'], why: 'Across 154 studies, losing sleep left people more anxious and less cheerful.', source: ['Palmer et al. 2023', 'https://doi.org/10.1037/bul0000410'] },
                { label: 'People', look: { energy_level: 'high', feeling_like: 'laughing' }, title: 'Send one message', steps: ['Think of someone you’d like to hear from.', 'Text them something short, like “Hey, I was thinking of you. How’s your week?”'], why: 'People underestimate how much others appreciate hearing from them.', source: ['Liu et al. 2022', 'https://doi.org/10.1037/pspi0000402'] },
                { label: 'Fresh air', look: { energy_level: 'moderate', physical: 'relaxed' }, title: 'Walk somewhere green', steps: ['Pick a place with trees or grass, like a park or a quiet part of campus.', 'Keep your phone in your bag.'], why: 'After a 90-minute walk in nature, people dwelled less on negative thoughts.', source: ['Bratman et al. 2015', 'https://doi.org/10.1073/pnas.1510459112'] },
                { label: 'Fun', look: { energy_level: 'high', thoughts: 'racing', physical: 'relaxed', feeling_like: 'laughing' }, title: 'Do one small thing you used to enjoy', steps: ['Think of something small, such as a song, a show or a snack.', 'Do it today, even if you don’t feel like it yet.'], why: 'Scheduling small, rewarding activities is one of the best-tested ways to lift low mood.', source: ['Ekers et al. 2014', 'https://doi.org/10.1371/journal.pone.0100100'] }
            ]
        },
        sleep: {
            name: 'Sleep and rest', title: 'Where are you in your day?',
            lead: 'Pick one to see what helps from here.', again: 'Pick another time', mood: 'sky',
            options: [
                { label: 'It’s still afternoon', look: { energy_level: 'high', physical: 'neutral' }, title: 'Skip caffeine from here on', steps: ['Switch to something without caffeine.', 'Pick the same bedtime and wake-up time as yesterday.'], why: 'The CDC lists both as habits for better sleep.', source: 'cdc' },
                { label: 'Bed is in an hour', look: { energy_level: 'moderate', physical: 'relaxed' }, title: 'Put your screens away', steps: ['Turn them off at least 30 minutes before bed.', 'Make your room cool and quiet.'], why: 'The CDC lists both as habits for better sleep.', source: 'cdc' },
                { label: 'I’m getting into bed', look: { energy_level: 'low', physical: 'relaxed', feeling_like: 'resting' }, title: 'Write tomorrow’s to-do list', steps: ['Take five minutes, on paper.', 'List what you need to do in the next few days.'], why: 'In a sleep-lab study of 57 young adults, those who wrote a to-do list fell asleep about 9 minutes sooner than those who wrote about finished tasks.', source: ['Scullin et al. 2018', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5758411'] },
                { label: 'I can’t fall asleep', look: { energy_level: 'low', thoughts: 'racing', physical: 'heavy' }, title: 'Get up for a little while', steps: ['If it’s been about 20 minutes, leave your bed.', 'Do something relaxing somewhere else.', 'Go back when you feel tired.'], why: 'The Mayo Clinic suggests this instead of lying awake.', source: ['Mayo Clinic, sleep tips', 'https://www.mayoclinic.org/healthy-lifestyle/adult-health/in-depth/sleep/art-20048379'] }
            ]
        }
    };
    const SOURCES = {
        lench: ['Heather Lench, on why bad feelings are useful', 'https://medicalxpress.com/news/2024-02-anger-sadness-boredom-anxiety-emotions.pdf'],
        cdc: ['CDC, About sleep', 'https://www.cdc.gov/sleep/about/index.html']
    };
    const CALM = { energy_level: 'moderate', thoughts: 'flowing', physical: 'relaxed' };

    const sheet = $('toolSheet');
    const panel = $('toolPanel');
    const body = $('toolBody');
    const figure = $('toolFigure');
    const toolShape = window.MoodLensShape.live($('toolShape'), CALM, { follow: sheet });
    let ticking = 0;
    let posing = 0;

    const whyHTML = ({ why, source }) => {
        if (!why) return '';
        const [title, url] = SOURCES[source] || source;
        return `<p class="tool-why">${why} <a class="small" href="${url}" target="_blank" rel="noopener">${title}</a></p>`;
    };

    // Swap what's in the pop-up. The heading takes the focus, so a screen reader
    // starts from the top of the new part.
    function show(html) {
        body.innerHTML = `<div class="tool-view">${html}</div>`;
        body.scrollTop = 0;
        body.querySelector('h3').focus({ preventScroll: true });
    }

    function colour(mood) {
        window.MoodLensShape.bloom(panel, mood);
    }

    // ---- The figure ----
    function light(part) {
        figure.classList.toggle('scanning', Boolean(part));
        figure.querySelectorAll('[data-part]').forEach(el => el.classList.toggle('on', el.dataset.part === part));
    }
    function pose({ head = 0, lift = 0, arm = 0, lean = 0, left = 0, right = 0 } = {}) {
        Object.entries({ head: `${head}deg`, lift: `${lift}px`, arm: `${arm}deg`, lean: `${lean}deg`, left: `${left}px`, right: `${right}px` })
            .forEach(([name, value]) => figure.style.setProperty(`--${name}`, value));
    }
    function move(step) {
        clearInterval(posing);
        const poses = step && step.poses;
        const beat = (step && step.beat) || 1900;
        figure.style.setProperty('--beat', `${beat * 0.85}ms`);
        pose(poses ? poses[0] : {});
        if (!poses || still) return;
        let n = 0;
        posing = setInterval(() => pose(poses[++n % poses.length]), beat);
    }

    // ---- Quick resets ----
    function guide(tool) {
        clearInterval(ticking);
        light();
        move();
        show(`<h3 class="prompt" tabindex="-1">${tool.title}</h3>
            <p class="lead">${tool.lead}</p>
            <div class="tool-foot"><button type="button" class="btn primary" data-do="start">Start</button><span class="small">About ${tool.minutes} minute${tool.minutes > 1 ? 's' : ''}</span></div>`);
        body.querySelector('[data-do="start"]').addEventListener('click', () => follow(tool));
    }

    function follow(tool) {
        let at = 0;
        let spent = 0;
        let last = performance.now();
        let paused = false;
        show(`<div class="tool-step" aria-live="polite"><h3 class="prompt" tabindex="-1"></h3><p class="lead"></p></div>
            <div class="tool-parts" aria-hidden="true">${tool.steps.map(() => '<i><b></b></i>').join('')}</div>
            <div class="tool-foot"><button type="button" class="btn" data-do="back">Back</button><button type="button" class="btn" data-do="pause">Pause</button><button type="button" class="btn primary" data-do="next">Next</button></div>`);
        const [back, pause, next] = body.querySelectorAll('.tool-foot button');
        const text = body.querySelector('.tool-step');
        const bars = body.querySelectorAll('.tool-parts b');

        function fill() {
            bars.forEach((bar, i) => { bar.style.transform = `scaleX(${i < at ? 1 : i > at ? 0 : Math.min(1, spent / tool.seconds)})`; });
        }
        function go(to) {
            if (to === tool.steps.length) return finish(tool);
            at = to;
            spent = 0;
            const step = tool.steps[at];
            text.querySelector('h3').textContent = step.title;
            text.querySelector('p').textContent = step.text;
            text.classList.remove('refocus');
            void text.offsetWidth; // starts the animation again
            text.classList.add('refocus');
            back.disabled = !at;
            light(step.part);
            move(paused ? null : step);
            toolShape.pulse(1);
            fill();
        }
        back.addEventListener('click', () => go(at - 1));
        next.addEventListener('click', () => go(at + 1));
        pause.addEventListener('click', () => {
            paused = !paused;
            pause.textContent = paused ? 'Resume' : 'Pause';
            move(paused ? null : tool.steps[at]);
        });
        ticking = setInterval(() => {
            const now = performance.now();
            if (!paused) spent += (now - last) / 1000;
            last = now;
            if (spent >= tool.seconds) go(at + 1);
            else fill();
        }, 100);
        go(0);
    }

    function finish(tool) {
        clearInterval(ticking);
        light();
        move();
        toolShape.swell();
        show(`<h3 class="prompt" tabindex="-1">You’re done</h3>
            <p class="lead">${tool.done}</p>${whyHTML(tool)}
            <div class="tool-foot"><button type="button" class="btn primary" data-do="close">Close</button><button type="button" class="btn quiet" data-do="again">Do it again</button></div>`);
        body.querySelector('[data-do="close"]').addEventListener('click', () => sheet.close());
        body.querySelector('[data-do="again"]').addEventListener('click', () => follow(tool));
    }

    function prompts(tool) {
        let at = 0;
        show(`<div class="tool-step" aria-live="polite"><h3 class="prompt" tabindex="-1"></h3></div>
            <p class="lead">${tool.lead}</p>${whyHTML(tool)}
            <div class="tool-foot"><button type="button" class="btn primary" data-do="next">Another question</button></div>`);
        const text = body.querySelector('.tool-step');
        function ask() {
            const [question, thoughts] = tool.prompts[at];
            text.firstElementChild.textContent = question;
            text.classList.remove('refocus');
            void text.offsetWidth;
            text.classList.add('refocus');
            body.scrollTop = 0;
            toolShape.set({ ...CALM, thoughts });
            toolShape.pulse(1);
        }
        body.querySelector('[data-do="next"]').addEventListener('click', () => {
            at = (at + 1) % tool.prompts.length;
            ask();
        });
        ask();
    }

    // ---- Learn ----
    function pick(tool) {
        toolShape.set(CALM);
        show(`<h3 class="prompt" tabindex="-1">${tool.title}</h3>
            <p class="lead">${tool.lead}</p>
            <div class="choices">${tool.options.map((option, i) => `<button type="button" class="choice" data-option="${i}">${option.label}</button>`).join('')}</div>`);
        body.querySelectorAll('.choice').forEach(button => {
            const option = tool.options[button.dataset.option];
            button.addEventListener('pointerenter', () => toolShape.set(option.look));
            button.addEventListener('click', () => answer(tool, option));
        });
    }

    function answer(tool, option) {
        toolShape.set(option.look);
        toolShape.swell();
        if (option.mood) colour(option.mood);
        show(`<p class="tool-picked">${option.label}</p>
            <h3 class="prompt" tabindex="-1">${option.title}</h3>
            <ol class="tool-steps${option.mood ? ' plain' : ''}">${option.steps.map(step => `<li>${step}</li>`).join('')}</ol>
            ${whyHTML(option)}
            <div class="tool-foot"><button type="button" class="btn" data-do="again">${tool.again}</button></div>`);
        body.querySelector('[data-do="again"]').addEventListener('click', () => pick(tool));
    }

    document.querySelectorAll('[data-tool]').forEach(row => {
        row.addEventListener('click', () => {
            const tool = GUIDES[row.dataset.tool];
            $('toolName').textContent = tool.name;
            panel.className = `tool-panel mood-${tool.mood || (tool.options ? tool.options[0].mood : 'green')}`;
            panel.style.backgroundColor = '';
            panel.classList.toggle('has-figure', Boolean(tool.figure));
            toolShape.set(CALM);
            sheet.showModal();
            if (tool.options) pick(tool);
            else if (tool.prompts) prompts(tool);
            else guide(tool);
        });
    });
    sheet.addEventListener('close', () => {
        clearInterval(ticking);
        clearInterval(posing);
    });
    sheet.addEventListener('click', (event) => { if (event.target === sheet) sheet.close(); });
})();
