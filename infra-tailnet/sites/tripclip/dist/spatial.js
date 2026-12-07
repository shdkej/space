// Project the glass labels through the same camera that draws the streets.
function createAtlas(onMove, onCameraChange) {
  const start = [135.774, 35.001];
  const host = document.getElementById('map');
  let vector, raster, latestFit;
  const updateCamera = () => onCameraChange(Boolean(vector), Boolean(vector && vector.getPitch() > 1));

  function fit(points) {
    latestFit = points;
    if (!points.length) return;
    const small = innerWidth <= 650;
    const w = host.clientWidth, h = host.clientHeight;
    const padding = {
      top: Math.min(small ? 150 : 115, h * .33),
      left: Math.min(small ? 56 : 145, w * .16),
      bottom: Math.min(small ? 173 : 147, h * .32),
      right: Math.min(small ? 54 : 140, w * .16)
    };
    const lons = points.map(p => p.lng), lats = points.map(p => p.lat);
    if (vector) {
      const extents = [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
      vector.fitBounds(extents, {padding, maxZoom: 16.5, duration: 0, bearing: vector.getBearing(), pitch: vector.getPitch()});
    } else if (raster) {
      raster.fitBounds(points.map(p => [p.lat,p.lng]), {
        paddingTopLeft:[padding.left,padding.top], paddingBottomRight:[padding.right,padding.bottom], maxZoom:17, animate:false
      });
    }
  }

  function useRaster() {
    if (raster) return;
    const center = vector?.getCenter();
    const zoom = vector?.getZoom();
    if (vector) { const previous = vector; vector = null; previous.remove(); }
    raster = L.map(host, {zoomControl:false, zoomSnap:.25}).setView(center ? [center.lat,center.lng] : [start[1],start[0]], zoom ? zoom+1 : 15);
    const layer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', {
      attribution:'Tiles © Esri', maxZoom:19
    }).addTo(raster);
    layer.on('tileerror', () => {
      const notice=document.getElementById('tileMessage');
      notice.textContent='지도 타일을 불러오지 못했어요. 연결 상태를 확인해 주세요.';
      notice.hidden=false;
    });
    layer.on('tileload', () => { document.getElementById('tileMessage').hidden=true; });
    raster.on('move zoom resize', onMove);
    raster.on('click', () => document.dispatchEvent(new Event('atlas-background-click')));
    if (latestFit) fit(latestFit);
    updateCamera();
    onMove();
  }

  try {
    vector = new maplibregl.Map({
      container:host, style:'assets/travel-map.json', center:start, zoom:14.7,
      pitch:43, bearing:-16, minZoom:2, maxZoom:19, maxPitch:65,
      attributionControl:{compact:true}, canvasContextAttributes:{antialias:true}
    });
    vector.on('move', onMove);
    vector.on('resize', onMove);
    vector.on('pitchend', updateCamera);
    vector.on('click', () => document.dispatchEvent(new Event('atlas-background-click')));
    let sourceErrors=0;
    vector.on('error', event => {
      if (vector && (event.sourceId==='openmaptiles' || !vector.getStyle()?.layers?.length) && ++sourceErrors >= 2) useRaster();
    });
    vector.once('load', () => { updateCamera(); onMove(); });
    // Some WebGL contexts initialise without ever drawing a basemap.
    setTimeout(() => { if (vector && !vector.isStyleLoaded() && !vector.queryRenderedFeatures().length) useRaster(); }, 12000);
  } catch { useRaster(); }
  updateCamera();
  return {
    fit,
    project(p) { return vector ? vector.project([p.lng,p.lat]) : raster.latLngToContainerPoint([p.lat,p.lng]); },
    zoom(delta) { if (vector) vector.easeTo({zoom:vector.getZoom()+delta,duration:220}); else raster.setZoom(raster.getZoom()+delta); },
    tilt() { if (vector) vector.easeTo({pitch:vector.getPitch()>1?0:43,duration:280}); }
  };
}
