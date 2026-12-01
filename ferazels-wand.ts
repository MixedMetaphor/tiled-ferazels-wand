type LevelSpriteData = {
  valid: number;
  kind: number;
  info: number[];
  where: [number, number];
};

type LevelData = {
  levelName: string;
  levelNum: number;
  flags: number[];
  info: number[];
  startingPos: [number, number];
  music: number;
  pxBackTilesetID: number;
  pxMidTilesetID: number;
  fgTilesetID: number;
  bgTilesetID: number;
  fgPatternTilesetID: number;
  fgOverlayTilesetID: number;
  spriteClutID: number;
  tileClutID: number;
  comboClutID: number;
  fgTileDefs: number[];
  bgTileDefs: number[];
  pxBackRowScrollSpeeds: number[];
  pxMidRowScrollSpeeds: number[];
  pxBackBaseScrollSpeed: number;
  pxMidBaseScrollSpeed: number;
  pxBackBaseSpeedH: number;
  pxBackBaseSpeedV: number;
  pxMidBaseSpeedH: number;
  pxMidBaseSpeedV: number;
  pxBackTileMapSizeH: number;
  pxBackTileMapSizeV: number;
  pxMidTileMapSizeH: number;
  pxMidTileMapSizeV: number;
  mainTileMapSizeH: number;
  mainTileMapSizeV: number;
  pxBackTileMap: number[];
  pxMidTileMap: number[];
  bgTileMap: number[];
  fgTileMap: number[];
  fgOverlayTileMap: number[];
  sprites: LevelSpriteData[];
};

type MapNode = {
  valid: number;
  levelName: string;
  levelNum: number;
  where: [number, number];
  links: number[];
  linkKinds: number[];
};

type MapData = {
  nodes: MapNode[];
  specialInfo: number[];
};

function loopTileMapLayer(
  layer: TileLayer,
  tilemap: number[],
  [tileMapSizeH, tileMapSizeV]: [number, number],
  callback: (t: number, x: number, y: number) => Tile | null,
) {
  let edit = layer.edit();
  tilemap.forEach((t, e) => {
    let x = e % tileMapSizeH;
    let y = Math.floor(e / tileMapSizeH);
    let tile = callback(t, x, y);
    if (tile === null) {
      return;
    }
    edit.setTile(x, y, tile);
  });
  edit.apply();
}

function fwRead(filename: string): TileMap {
  let f = new TextFile(filename);
  let dataJsonString = f.readAll();
  let data = JSON.parse(dataJsonString);

  let tm = new TileMap();
  tm.setProperty("Original JSON data", dataJsonString);

  if ("levelName" in data) {
    fwReadLevel(data, tm, filename);
  } else if ("nodes" in data) {
    fwReadMap(data, tm, filename);
  } else {
    throw new Error("couldn't tell what kind of data file this is");
  }

  return tm;
}

function fwReadLevel(data: LevelData, tm: TileMap, filename: string) {
  // not great
  let dirname = filename.replace(/\/[^/]+$/, "/");
  let worldData = Qt.resolvedUrl(dirname.concat("../../"));
  let worldDataFile = (path: string) => {
    return new URL(path, worldData.toString()).pathname;
  };

  tm.setSize(data.mainTileMapSizeH, data.mainTileMapSizeV);
  tm.setTileSize(32, 32);
  tm.setProperty("Level name", data.levelName);
  tm.setProperty("Music track", data.music);
  tm.setProperty("Level info", data.info);
  tm.setProperty("Level flags", data.flags);

  let loopParallaxTileMapLayer = (
    tm: TileMap,
    tilemap: number[],
    baseScrollSpeed: number,
    rowScrollSpeeds: number[],
    skipLeadingZeroes: boolean,
    [tileMapSizeH, tileMapSizeV]: [number, number],
    tileset: Tileset,
  ) => {
    let layerGroup = new GroupLayer(tileset.name);
    layerGroup.locked = true;
    tm.addLayer(layerGroup);

    let tilesetWidth = Math.floor(tileset.imageSize.width / 128);
    let editMap = new Map<number, TileLayerEdit>();
    var lead = 0;
    if (skipLeadingZeroes) {
      for (const e of rowScrollSpeeds.keys()) {
        lead = e;
        if (rowScrollSpeeds[e] !== 0) {
          break;
        }
      }
      rowScrollSpeeds = rowScrollSpeeds.slice(lead);
    }
    var skip = 0;
    let makeLayer = (rowSpeed: number) => {
      let layer = new TileLayer(`Speed:${rowSpeed}`);
      layer.size = Qt.size(tileMapSizeH * 4, tileMapSizeV * 4);
      layer.parallaxFactor = Qt.point(rowSpeed / 256, baseScrollSpeed / 256);
      layer.offset = Qt.point(0, lead);
      layerGroup.addLayer(layer);
      return layer.edit();
    };
    let getEdit = (row: number) => {
      let rowSpeed = rowScrollSpeeds[row];
      let edit = editMap.get(rowSpeed);
      if (edit === undefined) {
        edit = makeLayer(rowSpeed);
        editMap.set(rowSpeed, edit);
      }
      return edit;
    };
    tilemap.forEach((t, e) => {
      if (t < 0) {
        skip += 1;
        return;
      }
      let tx = t % tilesetWidth;
      let ty = Math.floor(t / tilesetWidth);
      e -= skip;
      let x = (e % tileMapSizeH) * 4;
      let y = Math.floor(e / tileMapSizeH) * 4 + 3;
      let rowmin = ty * 128;
      for (var i = 0; i < 128; i += 1) {
        getEdit(rowmin + i).setTile(x, y, tileset.tile(t));
      }
    });
    for (const edit of editMap.values()) {
      edit.apply();
    }
  };

  let pxb = new Tileset("Parallax background");
  pxb.setTileSize(128, 128);
  pxb.imageFileName = worldDataFile(`sprites/${data.pxBackTilesetID}.png`);
  tm.addTileset(pxb);

  loopParallaxTileMapLayer(
    tm,
    data.pxBackTileMap,
    data.pxBackBaseScrollSpeed,
    data.pxBackRowScrollSpeeds,
    false,
    [data.pxBackTileMapSizeH, data.pxBackTileMapSizeV],
    pxb,
  );

  let mainTileMapSize: [number, number] = [
    data.mainTileMapSizeH,
    data.mainTileMapSizeV,
  ];
  let bg = new Tileset("Background");
  bg.setTileSize(32, 32);
  bg.imageFileName = worldDataFile(`sprites/${data.bgTilesetID}.png`);
  data.bgTileDefs.forEach((d, e) => {
    bg.tile(e).setProperty("Tiledef", d);
  });
  tm.addTileset(bg);

  let bgl = new TileLayer("Background");
  loopTileMapLayer(bgl, data.bgTileMap, mainTileMapSize, (t) => {
    let bgt = t & 0xff;
    return bgt == 0 ? null : bg.tile(bgt - 1);
  });
  tm.addLayer(bgl);

  let fg = new Tileset("Foreground");
  fg.setTileSize(32, 32);
  fg.imageFileName = worldDataFile(`sprites/${data.fgTilesetID}.png`);
  data.fgTileDefs.forEach((d, e) => {
    fg.tile(e).setProperty("Tiledef", d);
  });
  tm.addTileset(fg);

  let fgl = new TileLayer("Foreground");
  loopTileMapLayer(fgl, data.fgTileMap, mainTileMapSize, (t) => {
    let fgt = t & 0xff;
    return fgt == 0 ? null : fg.tile(fgt - 1);
  });
  tm.addLayer(fgl);

  var fgo: Tileset;
  if (
    data.fgOverlayTilesetID != 0 &&
    data.fgOverlayTilesetID != data.fgTilesetID
  ) {
    fgo = new Tileset("Foreground overlay");
    fgo.setTileSize(32, 32);
    fgo.imageFileName = worldDataFile(`sprites/${data.fgOverlayTilesetID}.png`);
    tm.addTileset(fgo);
  } else {
    fgo = fg;
  }

  let fgol = new TileLayer("Foreground overlay");
  loopTileMapLayer(fgol, data.fgOverlayTileMap, mainTileMapSize, (t) => {
    if ((t & 0xff) != 101) {
      return null;
    }
    let fgt = t >> 8;
    return fgt == 0 ? null : fgo.tile(fgt - 1);
  });

  if (data.fgPatternTilesetID != 0) {
    let fgp = new Tileset("Foreground pattern");
    fgp.setTileSize(32, 32);
    fgp.imageFileName = worldDataFile(`sprites/${data.fgPatternTilesetID}.png`);
    tm.addTileset(fgp);
    let patternSize = data.flags[5] == 0 ? 8 : 6;
    let fgpTile = (x: number, y: number) => {
      return fgp.tile((x % patternSize) + (y % patternSize) * patternSize);
    };

    let fgpl = new TileLayer("Foreground pattern");
    fgpl.locked = true;
    loopTileMapLayer(fgpl, data.fgTileMap, mainTileMapSize, (t, x, y) => {
      let fgt = t & 0xff;
      return fgt == 96 ? fgpTile(x, y) : null;
    });
    tm.addLayer(fgpl);
    tm.addLayer(fgol);

    let fgopl = new TileLayer("Foreground overlay pattern");
    fgopl.locked = true;
    loopTileMapLayer(
      fgopl,
      data.fgOverlayTileMap,
      mainTileMapSize,
      (t, x, y) => {
        if ((t & 0xff) != 101) {
          return null;
        }
        let fgt = t >> 8;
        return fgt == 96 ? fgpTile(x, y) : null;
      },
    );
    tm.addLayer(fgopl);
  } else {
    tm.addLayer(fgol);
  }

  let cr = new Tileset("Crunch tiles");
  cr.setTileSize(32, 32);
  cr.imageFileName = worldDataFile("editor/crunch-tiles.png");
  tm.addTileset(cr);

  let crl = new TileLayer("Crunch tiles");
  crl.offset = Qt.point(16, 16);
  loopTileMapLayer(crl, data.fgTileMap, mainTileMapSize, (t, x, y) => {
    let crt = t >> 8;
    if ((crt & 0xf) > 4) {
      tiled.warn(`ignoring bogus crunch tile ${crt} @ (${x}, ${y})`, () => {});
      return null;
    }
    return (crt & 0xf0) == 0 ? null : cr.tile(crt & 0xf);
  });
  tm.addLayer(crl);

  let wd = new Tileset("Wind direction");
  wd.setTileSize(32, 32);
  wd.imageFileName = worldDataFile("editor/wind-direction.png");
  tm.addTileset(wd);

  let wdl = new TileLayer("Wind direction");
  loopTileMapLayer(wdl, data.fgOverlayTileMap, mainTileMapSize, (t, x, y) => {
    if ((t & 0xff) > 100) {
      return null;
    }
    let wdt = (t & 0xff) - 1;
    return wdt < 0 || wdt >= 36 ? null : wd.tile(wdt);
  });
  tm.addLayer(wdl);

  let ws = new Tileset("Wind strength");
  ws.setTileSize(32, 32);
  ws.imageFileName = worldDataFile("editor/wind-strength.png");
  tm.addTileset(ws);

  let wsl = new TileLayer("Wind strength");
  wsl.blendMode = BlendMode.Overlay;
  loopTileMapLayer(wsl, data.fgOverlayTileMap, mainTileMapSize, (t, x, y) => {
    if ((t & 0xff) > 100) {
      return null;
    }
    let wst = (t >> 8) - 1;
    return wst < 0 ? null : ws.tile(wst);
  });
  tm.addLayer(wsl);

  let spl = new ObjectGroup("Sprites");
  let rl = new ObjectGroup("Ropes");
  tm.addLayer(spl);
  tm.addLayer(rl);
  let sps = new Tileset("Sprites");
  tm.addTileset(sps);
  let spsMap = new Map();
  data.sprites.forEach((sprite, id) => {
    if (sprite.valid == 0) {
      return;
    }
    var spt = spsMap.get(sprite.kind);
    if (spt === undefined) {
      spt = sps.addTile();
      spt.imageFileName = worldDataFile(`editor/${sprite.kind}.png`);
      spsMap.set(sprite.kind, spt);
    }
    let obj = new MapObject();
    obj.tile = spt;
    obj.pos = Qt.point(sprite.where[1], sprite.where[0] + spt.size.height);
    obj.size = spt.size;
    obj.setProperty("id", id);
    obj.setProperty("kind", sprite.kind);
    obj.setProperty("validity", sprite.valid);
    spl.addObject(obj);
    if (sprite.kind >= 3020 && sprite.kind < 3040) {
      let rope = new MapObject(MapObject.Polyline);
      rope.polygon = [
        Qt.point(sprite.info[0] - obj.pos.x, sprite.info[1] - obj.pos.y),
        Qt.point(sprite.info[2] - obj.pos.x, sprite.info[3] - obj.pos.y),
      ];
      rope.pos = obj.pos;
      rl.addObject(rope);
      obj.setProperty("rope", tiled.objectRef(rope.id));
    } else {
      obj.setProperty("info", sprite.info);
    }
  });

  if (data.pxMidTilesetID !== 0) {
    let pxm = new Tileset("Parallax middle");
    pxm.setTileSize(128, 128);
    pxm.imageFileName = worldDataFile(`sprites/${data.pxMidTilesetID}.png`);
    tm.addTileset(pxm);

    loopParallaxTileMapLayer(
      tm,
      data.pxMidTileMap,
      data.pxMidBaseScrollSpeed,
      data.pxMidRowScrollSpeeds,
      true,
      [data.pxMidTileMapSizeH, data.pxMidTileMapSizeV],
      pxm,
    );
  }

  let lm = new Tileset("Light tiles");
  lm.setTileSize(32, 32);
  lm.imageFileName = worldDataFile("editor/lightmap.png");
  tm.addTileset(lm);

  let lml = new TileLayer("Light tiles");
  lml.blendMode = BlendMode.Multiply;
  loopTileMapLayer(lml, data.bgTileMap, mainTileMapSize, (t, x, y) => {
    let lt = (t >> 8) & 0xff;
    if (lt > 25 || lt < 0) {
      tiled.warn(
        `ignoring bogus light tile ${lt} / t:${t} @ (${x}, ${y})`,
        () => {},
      );
      return null;
    }
    return lt == 0 ? null : lm.tile(lt - 1);
  });
  tm.addLayer(lml);

  let ml = new ObjectGroup("Meta");
  let start = new MapObject(MapObject.Point, "Starting position");
  start.pos = Qt.point(data.startingPos[1], data.startingPos[0]);
  ml.addObject(start);
  tm.addLayer(ml);
}

function fwReadMap(data: MapData, tm: TileMap, filename: string) {
  // not great
  let dirname = filename.replace(/\/[^/]+$/, "/");
  let worldData = Qt.resolvedUrl(dirname.concat("../"));
  let worldDataFile = (path: string) => {
    return new URL(path, worldData.toString()).pathname;
  };

  let sps = new Tileset("Sprites");
  tm.addTileset(sps);

  let bgt = sps.addTile();
  bgt.imageFileName = worldDataFile(`sprites/7000.png`);
  tm.setSize(bgt.size.width, bgt.size.height);

  let nt = sps.addTile();
  nt.imageFileName = worldDataFile(`sprites/8001.png`);
  nt.imageRect = Qt.rect(0, 0, 24, 24);

  let bt = sps.addTile();
  bt.imageFileName = worldDataFile(`sprites/8002.png`);
  bt.imageRect = Qt.rect(72, 0, 24, 24);

  let bg = new ObjectGroup("Background");
  bg.locked = true;
  let bgo = new MapObject();
  bgo.tile = bgt;
  bgo.pos = Qt.point(0, bgt.size.height);
  bgo.size = bgt.size;
  bg.addObject(bgo);
  tm.addLayer(bg);

  let nl = new ObjectGroup("Nodes");
  let nodeMap = new Map<number, [MapObject, number[]]>();
  for (const e of data.nodes.keys()) {
    if (e === 0) {
      continue;
    }
    const node = data.nodes[e];
    if (node.valid === 0) {
      continue;
    }
    let n = new MapObject();
    n.tile = node.links[7] === 0 ? nt : bt;
    n.pos = Qt.point(node.where[1] - 12, node.where[0] - 12 + nt.size.height);
    n.size = nt.size;
    n.setProperty("id", e);
    n.setProperty("kind", tiled.propertyValue("MapNode", node.links[7]));
    n.setProperty("level", node.levelNum);
    nodeMap.set(e, [n, node.links.slice(0, 4)]);
    nl.addObject(n);
  }

  tm.addLayer(nl);

  for (const e of nodeMap.keys()) {
    const [node, links] = nodeMap.get(e);
    node.setProperty(
      "links",
      links.map((l) => {
        const node2 = nodeMap.get(l);
        return node2 !== undefined
          ? tiled.objectRef(node2[0].id)
          : tiled.objectRef(null);
      }),
    );
  }
}

type ScannedLevelLayers = {
  fg?: TileLayer;
  fgOverlay?: TileLayer;
  bg?: TileLayer;
  crunch?: TileLayer;
  windDirection?: TileLayer;
  windStrength?: TileLayer;
  light?: TileLayer;
  sprites?: ObjectGroup;
  meta?: ObjectGroup;
};

function scanLevelLayers(layers: Layer[], into: ScannedLevelLayers) {
  for (const layer of layers) {
    if (layer.isGroupLayer) {
      scanLevelLayers((<GroupLayer>layer).layers, into);
      continue;
    }

    switch (layer.name) {
      case "Foreground":
        into.fg = <TileLayer>layer;
        break;

      case "Foreground overlay":
        into.fgOverlay = <TileLayer>layer;
        break;

      case "Crunch tiles":
        into.crunch = <TileLayer>layer;
        break;

      case "Background":
        into.bg = <TileLayer>layer;
        break;

      case "Wind direction":
        into.windDirection = <TileLayer>layer;
        break;

      case "Wind strength":
        into.windStrength = <TileLayer>layer;
        break;

      case "Light tiles":
        into.light = <TileLayer>layer;
        break;

      case "Sprites":
        into.sprites = <ObjectGroup>layer;
        break;

      case "Meta":
        into.meta = <ObjectGroup>layer;
        break;
    }
  }
}

function mainTileMapLayers(layers: ScannedLevelLayers): TileLayer[] {
  return [layers.fg, layers.bg, layers.crunch].filter((x) => x !== undefined);
}

function checkNewSize(origSize: size, layers: TileLayer[]): [size, size] {
  var newSize = origSize;
  for (const layer of layers) {
    if (layer.size != newSize && newSize == origSize) {
      newSize = layer.size;
    }
  }
  for (const layer of layers) {
    if (layer.size != newSize) {
      throw new Error(
        `inconsistent layer ${layer.name} size ${layer.size} doesn't match others' ${newSize}`,
      );
    }
  }
  return [origSize, newSize];
}

function fwWrite(tm: TileMap, filename: string): string | undefined {
  let dataJsonString = tm.property("Original JSON data");
  if (typeof dataJsonString !== "string") {
    return "expected JSON data is not a string";
  }
  var data = JSON.parse(dataJsonString);
  var dataError: string | undefined;
  if ("levelName" in data) {
    dataError = fwWriteLevel(data, tm);
  } else if ("nodes" in data) {
    dataError = fwWriteMap(data, tm);
  } else {
    return "couldn't tell what kind of data file this is";
  }

  if (dataError !== undefined) {
    return dataError;
  }

  let f = new TextFile(filename, TextFile.WriteOnly);
  f.write(JSON.stringify(data));
  f.commit();
  return;
}

function fwWriteLevel(data: LevelData, tm: TileMap): string | undefined {
  data.levelName = tm.resolvedProperty("Level name");
  data.music = tm.resolvedProperty("Music track");
  data.info = tm.resolvedProperty("Level info");
  data.flags = tm.resolvedProperty("Level flags");
  var layers: ScannedLevelLayers = {};
  scanLevelLayers(tm.layers, layers);

  for (const obj of layers.meta?.objects || []) {
    switch (obj.name) {
      case "Starting position":
        data.startingPos = [Math.floor(obj.y), Math.floor(obj.x)];
        break;
    }
  }

  let [mainTileMapOldSize, mainTileMapSize] = checkNewSize(
    Qt.size(data.mainTileMapSizeH, data.mainTileMapSizeV),
    mainTileMapLayers(layers),
  );
  let mainTileMapLength = mainTileMapSize.width * mainTileMapSize.height;
  data.mainTileMapSizeH = mainTileMapSize.width;
  data.mainTileMapSizeV = mainTileMapSize.height;

  // TODO: write back fg/bg tiledefs

  data.fgTileMap = [...Array(mainTileMapLength)].map((_, e) => {
    let x = e % mainTileMapSize.width;
    let y = Math.floor(e / mainTileMapSize.width);
    let t = 0;
    var nft = 0;
    var nct = 0;
    if (x < mainTileMapOldSize.width && y < mainTileMapOldSize.height) {
      let te = x + y * mainTileMapOldSize.width;
      t = data.fgTileMap[te];
    }
    if (layers.fg) {
      let tile = layers.fg.tileAt(x, y);
      if (tile !== null) {
        nft = tile.id + 1;
      }
    } else {
      nft = t & 0xff;
    }
    if (layers.crunch) {
      let tile = layers.crunch.tileAt(x, y);
      if (tile !== null) {
        nct = tile.id;
        // preserve original 'crunch direction' nybble if present. only works if the tilemap wasn't resized with an offset.
        let dir = (t >> 8) & 0xf0;
        if (dir != 0) {
          nct |= dir;
        } else {
          nct |= 0x10;
        }
      }
    } else {
      nct |= t >> 8;
    }
    return nft | (nct << 8);
  });

  data.bgTileMap = [...Array(mainTileMapLength)].map((_, e) => {
    let x = e % mainTileMapSize.width;
    let y = Math.floor(e / mainTileMapSize.width);
    let t = 0;
    if (x < mainTileMapOldSize.width && y < mainTileMapOldSize.height) {
      let te = x + y * mainTileMapOldSize.width;
      t = data.bgTileMap[te];
    }
    var nbt = 0;
    var nlt = 0;
    if (layers.bg) {
      let tile = layers.bg.tileAt(x, y);
      if (tile !== null) {
        nbt = tile.id + 1;
      }
    } else {
      nbt = t & 0xff;
    }
    if (layers.light) {
      let tile = layers.light.tileAt(x, y);
      if (tile !== null) {
        nlt = tile.id + 1;
      }
    } else {
      nlt = t >> 8;
    }
    return nbt | (nlt << 8);
  });

  data.fgOverlayTileMap = [...Array(mainTileMapLength)].map((_, e) => {
    let x = e % mainTileMapSize.width;
    let y = Math.floor(e / mainTileMapSize.width);
    let t = 0;
    if (x < mainTileMapOldSize.width && y < mainTileMapOldSize.height) {
      let te = x + y * mainTileMapOldSize.width;
      t = data.fgOverlayTileMap[te];
    }
    var nt = 0;
    if (layers.fgOverlay) {
      let tile = layers.fgOverlay.tileAt(x, y);
      if (tile !== null) {
        nt = ((tile.id + 1) << 8) | 101;
      }
    }
    if (nt === 0 && layers.windDirection && layers.windStrength) {
      let wd = layers.windDirection.tileAt(x, y);
      if (wd !== null) {
        nt = wd.id + 1;
      }
      let ws = layers.windStrength.tileAt(x, y);
      if (ws !== null) {
        nt |= (ws.id + 1) << 8;
      }
    }
    return nt;
  });

  if (layers.sprites) {
    let spritesMap = new Map<number, MapObject>();
    for (const obj of layers.sprites.objects) {
      let id = obj.resolvedProperty("id");
      if (id === undefined) continue;
      spritesMap.set(id, obj);
    }
    data.sprites = data.sprites.map((s, e) => {
      let obj = spritesMap.get(e);
      if (obj === undefined) {
        s.valid = 0;
        return s;
      }
      s.kind = obj.resolvedProperty("kind");
      s.valid = obj.resolvedProperty("validity");
      let rope = obj.resolvedProperty("rope");
      if (rope !== undefined) {
        let r = <MapObject>rope;
        let points = r.polygon.map((p) => [
          Math.floor(p.x + r.x),
          Math.floor(p.y + r.y),
        ]);
        if (points.length !== 2) {
          throw new Error(`ropes must be two points, not ${points}`);
        }
        s.info = points[0].concat(points[1]);
      } else {
        s.info = obj.resolvedProperty("info");
      }
      s.where = [Math.floor(obj.y) - obj.size.height, Math.floor(obj.x)];
      return s;
    });
  }

  return;
}

type ScannedMapLayers = {
  nodes?: ObjectGroup;
};

function scanMapLayers(layers: Layer[], into: ScannedMapLayers) {
  for (const layer of layers) {
    if (layer.isGroupLayer) {
      scanMapLayers((<GroupLayer>layer).layers, into);
      continue;
    }

    switch (layer.name) {
      case "Nodes":
        into.nodes = <ObjectGroup>layer;
        break;
    }
  }
}

function fwWriteMap(data: MapData, tm: TileMap): string | undefined {
  var layers: ScannedMapLayers = {};
  scanMapLayers(tm.layers, layers);

  if (layers.nodes) {
    let nodesByMapIdMap = new Map<number, MapObject>();
    let nodesByTiledIdMap = new Map<number, MapObject>();
    for (const obj of layers.nodes.objects) {
      let id = obj.resolvedProperty("id");
      if (id === undefined) continue;
      nodesByMapIdMap.set(id, obj);
      nodesByTiledIdMap.set(obj.id, obj);
    }
    data.nodes = data.nodes.map((s, e) => {
      let obj = nodesByMapIdMap.get(e);
      if (obj === undefined) {
        s.valid = 0;
        return s;
      }
      s.levelNum = obj.resolvedProperty("level");
      s.valid = 1;
      s.where = [
        Math.floor(obj.y) - obj.size.height + 12,
        Math.floor(obj.x) + 12,
      ];
      let objLinks = [...obj.resolvedProperty("links")];
      s.links = s.links.map((l, e) => {
        if (e === 7) {
          return obj.resolvedProperty("kind")?.value;
        } else if (e > 3) {
          return l;
        }
        let linkedId = objLinks[e]?.id;
        if (linkedId === 0 || linkedId === undefined) {
          return 0;
        }
        let linked = nodesByTiledIdMap.get(linkedId);
        return <number>linked?.resolvedProperty("id") || 0;
      });
      return s;
    });
  }

  return;
}

tiled.registerMapFormat("ferazels-wand", {
  extension: "json",
  name: "Ferazel's Wand level data",
  read: fwRead,
  write: fwWrite,
});

var needsEnums = false;
try {
  tiled.propertyValue("MapNode", 0);
} catch (e) {
  needsEnums = true;
}
if (needsEnums) {
  const MapNode = tiled.project.addEnumType("MapNode");
  MapNode.name = "MapNode";
  MapNode.values = ["node", "boss"];
}
