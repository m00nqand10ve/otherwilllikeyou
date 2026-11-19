import './outro.css';

/**
 * The end of the segment: the room goes dark and the act closes.
 *
 * A fade to black rather than a scoreboard — the match is not what ended here,
 * the evening did. The restart button only exists because this is a build
 * someone is watching repeatedly; the shipping version returns to the story
 * instead.
 */
export class Outro {
  constructor(root, { onRestart } = {}) {
    this.onRestart = onRestart;
    this.el = document.createElement('div');
    this.el.id = 'outro';
    this.el.innerHTML = TEMPLATE;
    root.appendChild(this.el);
    this.dom = {
      act: this.el.querySelector('.act'),
      title: this.el.querySelector('.title'),
      note: this.el.querySelector('.note'),
      restart: this.el.querySelector('button')
    };
    this.dom.restart.addEventListener('click', () => {
      this.hide();
      this.onRestart?.();
    });
  }

  show({ act = '第一幕', title = OurStory.t("s01-04.outro.002"), note = OurStory.t("s01-04.outro.001") } = {}) {
    this.dom.act.textContent = act;
    this.dom.title.textContent = title;
    this.dom.note.textContent = note;
    this.el.classList.add('show');
  }

  hide() {
    this.el.classList.remove('show');
  }

  get visible() {
    return this.el.classList.contains('show');
  }
}

const TEMPLATE = OurStory.t("s01-04.outro.003");
