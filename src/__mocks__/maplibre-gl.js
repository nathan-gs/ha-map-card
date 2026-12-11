export class Map {
  constructor() {
    this._canvas = document.createElement("canvas");
  }
  on() {}
  off() {}
  remove() {}
  jumpTo() {}
  resize() {}
  setStyle() {}
  getStyle() {
    return { sources: {} };
  }
  getSource() {
    return null;
  }
  getCanvas() {
    return this._canvas;
  }
  setTransformConstrain() {}
}

export default { Map };
