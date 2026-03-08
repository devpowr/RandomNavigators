import React, { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Navigation, Loader2, MapPin, Activity, RefreshCw, Crosshair, Trash2, BookmarkPlus, History, X, Menu, ChevronRight } from 'lucide-react';

// Fix Leaflet's default icon path issues
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Custom icons for start and end
const startIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

const endIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

// Helper to calculate destination point given distance and bearing
function destinationPoint(lat: number, lng: number, distanceKm: number, bearingRad: number): [number, number] {
  const R = 6371; // Earth's radius in km
  const lat1 = (lat * Math.PI) / 180;
  const lng1 = (lng * Math.PI) / 180;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(distanceKm / R) +
      Math.cos(lat1) * Math.sin(distanceKm / R) * Math.cos(bearingRad)
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearingRad) * Math.sin(distanceKm / R) * Math.cos(lat1),
      Math.cos(distanceKm / R) - Math.sin(lat1) * Math.sin(lat2)
    );

  return [(lat2 * 180) / Math.PI, (lng2 * 180) / Math.PI];
}

// Helper to calculate distance between two lat/lng points in km
function getDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) * 
    Math.sin(dLon / 2) * Math.sin(dLon / 2); 
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); 
  return R * c;
}

// Helper to get bearing from point 1 to point 2
function getBearing(lat1: number, lon1: number, lat2: number, lon2: number) {
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const l1 = lat1 * (Math.PI / 180);
  const l2 = lat2 * (Math.PI / 180);

  const y = Math.sin(dLon) * Math.cos(l2);
  const x = Math.cos(l1) * Math.sin(l2) - Math.sin(l1) * Math.cos(l2) * Math.cos(dLon);
  return Math.atan2(y, x);
}

// Generate waypoints for a route
function generateWaypoints(startLat: number, startLng: number, endLat: number, endLng: number, targetDistanceKm: number): [number, number][] {
  const isLoop = startLat === endLat && startLng === endLng;
  
  if (isLoop) {
    const numPoints = 6;
    const radius = targetDistanceKm / (2 * Math.PI);
    const centerAngle = Math.random() * 2 * Math.PI;
    const center = destinationPoint(startLat, startLng, radius, centerAngle);
    
    const waypoints: [number, number][] = [[startLng, startLat]];
    const startAngleToCenter = getBearing(center[0], center[1], startLat, startLng);
    
    for (let i = 1; i < numPoints; i++) {
      const angleOffset = (i / numPoints) * 2 * Math.PI;
      const angle = startAngleToCenter + angleOffset + (Math.random() * 0.5 - 0.25);
      const jitteredRadius = radius * (0.5 + Math.random() * 1.0); 
      const p = destinationPoint(center[0], center[1], jitteredRadius, angle);
      waypoints.push([p[1], p[0]]);
    }
    waypoints.push([startLng, startLat]);
    return waypoints;
  } else {
    const L = getDistanceKm(startLat, startLng, endLat, endLng);
    const D_prime = targetDistanceKm / 1.3; 

    if (D_prime <= L * 1.1) {
      return [
        [startLng, startLat],
        [endLng, endLat]
      ];
    }

    const numPoints = 4;
    const a = D_prime / 2;
    const c = L / 2;
    const b = Math.sqrt(Math.max(0, a * a - c * c));

    const waypoints: [number, number][] = [[startLng, startLat]];
    
    const midLat = (startLat + endLat) / 2;
    const midLng = (startLng + endLng) / 2;
    const bearing = getBearing(startLat, startLng, endLat, endLng);

    const direction = Math.random() > 0.5 ? 1 : -1; 
    
    for (let i = 1; i <= numPoints; i++) {
      const progress = i / (numPoints + 1);
      const t = Math.PI - (progress * Math.PI); 
      
      const jitterX = (Math.random() - 0.5) * (a * 0.4);
      const jitterY = (Math.random() - 0.5) * (b * 0.4);
      
      const x = a * Math.cos(t) + jitterX;
      const y = direction * b * Math.sin(t) + jitterY;

      const distMidToW = Math.sqrt(x*x + y*y);
      const angleMidToW = Math.atan2(y, x);
      const globalBearing = bearing + angleMidToW;

      const w = destinationPoint(midLat, midLng, distMidToW, globalBearing);
      waypoints.push([w[1], w[0]]);
    }

    waypoints.push([endLng, endLat]);
    return waypoints;
  }
}



// Component to handle map updates (centering, fitting bounds)
function MapUpdater({ center, routeCoords }: { center: [number, number], routeCoords: [number, number][] | null }) {
  const map = useMap();
  
  useEffect(() => {
    if (routeCoords && routeCoords.length > 0) {
      const bounds = L.latLngBounds(routeCoords);
      map.fitBounds(bounds, { padding: [50, 50] });
    } else if (center) {
      map.setView(center, map.getZoom());
    }
  }, [center, routeCoords, map]);
  
  return null;
}

// Component to handle map clicks for picking locations
function MapEventsHandler({ pickingMode, onLocationPicked }: { pickingMode: 'start' | 'end' | null, onLocationPicked: (latlng: [number, number]) => void }) {
  const map = useMapEvents({
    click(e) {
      if (pickingMode) {
        onLocationPicked([e.latlng.lat, e.latlng.lng]);
      }
    },
  });

  useEffect(() => {
    if (pickingMode) {
      map.getContainer().style.cursor = 'crosshair';
    } else {
      map.getContainer().style.cursor = '';
    }
  }, [pickingMode, map]);

  return null;
}

type RouteHistoryItem = {
  id: string;
  distance: number;
  duration: number;
  activity: 'foot' | 'bike';
  date: string;
  coords: [number, number][];
};

export default function App() {
  const [distanceInput, setDistanceInput] = useState<string>('5');
  const [activity, setActivity] = useState<'foot' | 'bike'>('foot');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [startLocation, setStartLocation] = useState<[number, number] | null>(null);
  const [endLocation, setEndLocation] = useState<[number, number] | null>(null);
  const [pickingMode, setPickingMode] = useState<'start' | 'end' | null>(null);
  
  const [routeCoords, setRouteCoords] = useState<[number, number][] | null>(null);
  const [routeStats, setRouteStats] = useState<{ distance: number; duration: number } | null>(null);

  const [history, setHistory] = useState<RouteHistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Load history from local storage
  useEffect(() => {
    const savedHistory = localStorage.getItem('routeHistory');
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory));
      } catch (e) {
        console.error("Failed to parse history", e);
      }
    }
  }, []);

  // Save history to local storage
  useEffect(() => {
    localStorage.setItem('routeHistory', JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    // Get user location on mount
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setStartLocation([pos.coords.latitude, pos.coords.longitude]);
        },
        (err) => {
          console.error("Geolocation error:", err);
          setStartLocation([13.0827, 80.2707]); // Default to Chennai
        }
      );
    } else {
      setStartLocation([13.0827, 80.2707]); // Default to Chennai
    }
    
    // Auto-close sidebar on mobile initially
    if (window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  }, []);

  const handleLocationPicked = (latlng: [number, number]) => {
    if (pickingMode === 'start') {
      setStartLocation(latlng);
    } else if (pickingMode === 'end') {
      setEndLocation(latlng);
    }
    setPickingMode(null);
  };

  const useCurrentLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setStartLocation([pos.coords.latitude, pos.coords.longitude]);
        },
        (err) => {
          alert("Could not get your location.");
        }
      );
    }
  };

  const generateRoute = async () => {
    const distance = parseFloat(distanceInput);
    if (isNaN(distance) || distance <= 0) {
      setError("Please enter a valid distance greater than 0.");
      return;
    }

    if (!startLocation) return;
    setLoading(true);
    setError(null);
    setRouteCoords(null);
    setRouteStats(null);
    setPickingMode(null);

    const actualEndLocation = endLocation || startLocation;

    try {
      let bestRoute = null;
      let bestDiff = Infinity;

      for (let i = 0; i < 5; i++) {
        const waypoints = generateWaypoints(
          startLocation[0], startLocation[1], 
          actualEndLocation[0], actualEndLocation[1], 
          distance
        );
        const coordsStr = waypoints.map((wp) => `${wp[0]},${wp[1]}`).join(';');
        
        let profile = activity;
        const url = `https://router.project-osrm.org/route/v1/${profile}/${coordsStr}?overview=full&geometries=geojson`;
        
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error('Failed to fetch route from routing service.');
        }
        
        const data = await response.json();
        if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
          continue;
        }

        const route = data.routes[0];
        const routeDistKm = route.distance / 1000;
        const diff = Math.abs(routeDistKm - distance);

        if (diff < bestDiff) {
          bestDiff = diff;
          bestRoute = route;
        }

        if (diff / distance < 0.2) {
          break;
        }
      }

      if (!bestRoute) {
        throw new Error('Could not generate a valid route. Try a different distance or location.');
      }

      const latLngs: [number, number][] = bestRoute.geometry.coordinates.map((coord: number[]) => [coord[1], coord[0]]);
      
      setRouteCoords(latLngs);
      setRouteStats({
        distance: bestRoute.distance / 1000,
        duration: bestRoute.duration / 60,
      });
      
      // On mobile, close sidebar to show map
      if (window.innerWidth < 768) {
        setSidebarOpen(false);
      }

    } catch (err: any) {
      setError(err.message || 'An error occurred while generating the route.');
    } finally {
      setLoading(false);
    }
  };

  const clearRoute = () => {
    setRouteCoords(null);
    setRouteStats(null);
    setError(null);
  };

  const saveToHistory = () => {
    if (!routeCoords || !routeStats) return;
    
    const newItem: RouteHistoryItem = {
      id: Date.now().toString(),
      distance: routeStats.distance,
      duration: routeStats.duration,
      activity,
      date: new Date().toISOString(),
      coords: routeCoords
    };
    
    setHistory([newItem, ...history]);
    alert("Route saved to history!");
  };

  const loadHistoryRoute = (item: RouteHistoryItem) => {
    setRouteCoords(item.coords);
    setRouteStats({ distance: item.distance, duration: item.duration });
    setActivity(item.activity);
    setShowHistory(false);
    if (window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const deleteHistoryRoute = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setHistory(history.filter(item => item.id !== id));
  };

  return (
    <div className="flex h-screen bg-stone-50 text-stone-900 font-sans overflow-hidden relative">
      
      {/* Mobile Sidebar Toggle */}
      <button 
        onClick={() => setSidebarOpen(!sidebarOpen)}
        className="md:hidden absolute top-4 left-4 z-[1000] bg-white p-3 rounded-xl shadow-lg border border-stone-200 text-stone-700"
      >
        <Menu size={24} />
      </button>

      {/* Sidebar Overlay for Mobile */}
      {sidebarOpen && (
        <div 
          className="md:hidden fixed inset-0 bg-black/20 z-[998]"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`
        fixed md:static inset-y-0 left-0 z-[999] w-full max-w-[320px] md:w-80 
        bg-white shadow-2xl md:shadow-xl flex flex-col transition-transform duration-300 ease-in-out
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
      `}>
        <div className="flex items-center justify-between p-6 pb-4 border-b border-stone-100">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-100 text-emerald-600 rounded-xl">
              <Navigation size={24} />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">Random Route</h1>
          </div>
          <button 
            className="md:hidden p-2 text-stone-400 hover:text-stone-600"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        {showHistory ? (
          <div className="flex-1 overflow-y-auto p-6 flex flex-col">
            <div className="flex items-center gap-2 mb-6">
              <button 
                onClick={() => setShowHistory(false)}
                className="p-1 -ml-1 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100"
              >
                <ChevronRight size={20} className="rotate-180" />
              </button>
              <h2 className="font-medium text-stone-800">Saved Routes</h2>
            </div>
            
            {history.length === 0 ? (
              <div className="text-center text-stone-500 mt-10 text-sm">
                No saved routes yet.
              </div>
            ) : (
              <div className="space-y-3">
                {history.map(item => (
                  <div 
                    key={item.id} 
                    onClick={() => loadHistoryRoute(item)}
                    className="p-4 border border-stone-200 rounded-xl hover:border-emerald-300 hover:bg-emerald-50 cursor-pointer transition-colors group relative"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex items-center gap-1.5 text-stone-600">
                        {item.activity === 'foot' ? <Activity size={14} /> : <Navigation size={14} />}
                        <span className="text-xs font-medium uppercase tracking-wider">{item.activity}</span>
                      </div>
                      <span className="text-xs text-stone-400">
                        {new Date(item.date).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex gap-4">
                      <div>
                        <div className="font-semibold text-stone-800">{item.distance.toFixed(1)} km</div>
                      </div>
                      <div>
                        <div className="font-semibold text-stone-800">{Math.round(item.duration)} min</div>
                      </div>
                    </div>
                    <button 
                      onClick={(e) => deleteHistoryRoute(item.id, e)}
                      className="absolute top-3 right-3 p-1.5 text-stone-300 hover:text-red-500 hover:bg-red-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Location Pickers */}
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-stone-600">Start Location</label>
                <div className="flex gap-2 mt-1">
                  <button 
                    onClick={() => {
                      setPickingMode(pickingMode === 'start' ? null : 'start');
                      if (window.innerWidth < 768) setSidebarOpen(false);
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg border text-sm flex items-center justify-center gap-2 transition-colors ${pickingMode === 'start' ? 'bg-emerald-50 border-emerald-500 text-emerald-700' : 'bg-white border-stone-200 hover:bg-stone-50'}`}
                  >
                    <MapPin size={16} />
                    {pickingMode === 'start' ? 'Click on map...' : 'Pick Start'}
                  </button>
                  <button 
                    onClick={useCurrentLocation}
                    className="py-2 px-3 rounded-lg border bg-white border-stone-200 hover:bg-stone-50 text-stone-600" 
                    title="Use Current Location"
                  >
                    <Crosshair size={16} />
                  </button>
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-stone-600">End Location</label>
                <div className="flex gap-2 mt-1">
                  <button 
                    onClick={() => {
                      setPickingMode(pickingMode === 'end' ? null : 'end');
                      if (window.innerWidth < 768) setSidebarOpen(false);
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg border text-sm flex items-center justify-center gap-2 transition-colors ${pickingMode === 'end' ? 'bg-emerald-50 border-emerald-500 text-emerald-700' : 'bg-white border-stone-200 hover:bg-stone-50'}`}
                  >
                    <MapPin size={16} />
                    {pickingMode === 'end' ? 'Click on map...' : (endLocation ? 'Change End' : 'Same as Start')}
                  </button>
                  {endLocation && (
                    <button 
                      onClick={() => setEndLocation(null)}
                      className="py-2 px-3 rounded-lg border bg-white border-stone-200 hover:bg-red-50 hover:border-red-200 hover:text-red-600 text-sm transition-colors" 
                      title="Clear End Location"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="h-px bg-stone-200 w-full"></div>

            {/* Distance Input */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-stone-600">Target Distance (km)</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={distanceInput}
                  onChange={(e) => setDistanceInput(e.target.value)}
                  className="flex-1 px-3 py-2 border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent font-mono"
                  placeholder="e.g. 5.0"
                />
                <span className="text-stone-500 font-medium px-2">km</span>
              </div>
            </div>

            {/* Activity Type */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-stone-600">Activity</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setActivity('foot')}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border transition-colors ${
                    activity === 'foot'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 font-medium'
                      : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  <Activity size={18} />
                  Walk
                </button>
                <button
                  onClick={() => setActivity('bike')}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border transition-colors ${
                    activity === 'bike'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 font-medium'
                      : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  <Navigation size={18} />
                  Cycle
                </button>
              </div>
            </div>

            <button
              onClick={generateRoute}
              disabled={loading || !startLocation}
              className="w-full py-3 px-4 bg-stone-900 hover:bg-stone-800 text-white rounded-xl font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed mt-4"
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <RefreshCw size={18} />
                  Generate Route
                </>
              )}
            </button>

            {error && (
              <div className="p-4 bg-red-50 text-red-600 rounded-xl text-sm">
                {error}
              </div>
            )}

            {/* Route Stats & Actions */}
            {routeStats && (
              <div className="mt-6 p-5 bg-stone-100 rounded-2xl space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-sm font-semibold text-stone-500 uppercase tracking-wider">Route Details</h3>
                  <div className="flex gap-1">
                    <button 
                      onClick={saveToHistory}
                      className="p-1.5 text-stone-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                      title="Save Route"
                    >
                      <BookmarkPlus size={18} />
                    </button>
                    <button 
                      onClick={clearRoute}
                      className="p-1.5 text-stone-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title="Clear Route"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-2xl font-light tracking-tight">
                      {routeStats.distance.toFixed(1)} <span className="text-base text-stone-500">km</span>
                    </div>
                    <div className="text-xs text-stone-500 mt-1">Actual Distance</div>
                  </div>
                  <div>
                    <div className="text-2xl font-light tracking-tight">
                      {Math.round(routeStats.duration)} <span className="text-base text-stone-500">min</span>
                    </div>
                    <div className="text-xs text-stone-500 mt-1">Est. Time</div>
                  </div>
                </div>
              </div>
            )}
            
            <button 
              onClick={() => setShowHistory(true)}
              className="w-full py-3 px-4 bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 rounded-xl font-medium transition-colors flex items-center justify-center gap-2 mt-4"
            >
              <History size={18} />
              View Saved Routes
            </button>
          </div>
        )}
      </div>

      {/* Map Area */}
      <div className="flex-1 relative z-10 h-full w-full">
        {!startLocation ? (
          <div className="absolute inset-0 flex items-center justify-center bg-stone-100">
            <div className="flex flex-col items-center gap-3 text-stone-500">
              <Loader2 size={32} className="animate-spin" />
              <p>Locating you...</p>
            </div>
          </div>
        ) : (
          <div className="w-full h-full relative">
            <MapContainer 
              center={startLocation} 
              zoom={13} 
              className="w-full h-full absolute inset-0"
              zoomControl={false}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              
              <MapUpdater center={startLocation} routeCoords={routeCoords} />
              <MapEventsHandler pickingMode={pickingMode} onLocationPicked={handleLocationPicked} />

              <Marker position={startLocation} icon={startIcon} />
              {endLocation && <Marker position={endLocation} icon={endIcon} />}
              
              {routeCoords && (
                <Polyline 
                  positions={routeCoords} 
                  color="#10b981" 
                  weight={5} 
                  opacity={0.8} 
                />
              )}
            </MapContainer>
            
            {pickingMode && (
              <div className="absolute top-20 md:top-4 left-1/2 -translate-x-1/2 z-[1000] bg-stone-900 text-white px-4 py-2 rounded-full shadow-lg text-sm font-medium animate-pulse pointer-events-none whitespace-nowrap">
                Click map to set {pickingMode} location
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

