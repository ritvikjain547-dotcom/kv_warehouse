"use strict";

/**
 * Comprehensive India logistics city database:
 * All 28 States (Capital + 3 Major Cities each) and 8 Union Territories (Capital + major hubs).
 * Coordinates are verified decimal degrees (WGS84) for accurate OSRM / Google Maps routing.
 */
const INDIA_STATES = [
  {
    state: "Andhra Pradesh",
    type: "State",
    cities: [
      { name: "Amaravati", isCapital: true, tier: "Capital", lat: 16.5062, lng: 80.6480 },
      { name: "Visakhapatnam", isCapital: false, tier: "Major", lat: 17.6868, lng: 83.2185 },
      { name: "Vijayawada", isCapital: false, tier: "Major", lat: 16.5062, lng: 80.6480 },
      { name: "Tirupati", isCapital: false, tier: "Major", lat: 13.6288, lng: 79.4192 }
    ]
  },
  {
    state: "Arunachal Pradesh",
    type: "State",
    cities: [
      { name: "Itanagar", isCapital: true, tier: "Capital", lat: 27.0844, lng: 93.6053 },
      { name: "Naharlagun", isCapital: false, tier: "Major", lat: 27.1047, lng: 93.6947 },
      { name: "Pasighat", isCapital: false, tier: "Major", lat: 28.0660, lng: 95.3263 },
      { name: "Tawang", isCapital: false, tier: "Major", lat: 27.5860, lng: 91.8594 }
    ]
  },
  {
    state: "Assam",
    type: "State",
    cities: [
      { name: "Dispur", isCapital: true, tier: "Capital", lat: 26.1433, lng: 91.7898 },
      { name: "Guwahati", isCapital: false, tier: "Major", lat: 26.1445, lng: 91.7362 },
      { name: "Silchar", isCapital: false, tier: "Major", lat: 24.8333, lng: 92.7789 },
      { name: "Dibrugarh", isCapital: false, tier: "Major", lat: 27.4728, lng: 94.9120 }
    ]
  },
  {
    state: "Bihar",
    type: "State",
    cities: [
      { name: "Patna", isCapital: true, tier: "Capital", lat: 25.5941, lng: 85.1376 },
      { name: "Gaya", isCapital: false, tier: "Major", lat: 24.7914, lng: 85.0002 },
      { name: "Bhagalpur", isCapital: false, tier: "Major", lat: 25.2425, lng: 86.9842 },
      { name: "Muzaffarpur", isCapital: false, tier: "Major", lat: 26.1209, lng: 85.3647 }
    ]
  },
  {
    state: "Chhattisgarh",
    type: "State",
    cities: [
      { name: "Raipur", isCapital: true, tier: "Capital", lat: 21.2514, lng: 81.6296 },
      { name: "Bhilai", isCapital: false, tier: "Major", lat: 21.1938, lng: 81.3509 },
      { name: "Bilaspur", isCapital: false, tier: "Major", lat: 22.0797, lng: 82.1409 },
      { name: "Korba", isCapital: false, tier: "Major", lat: 22.3595, lng: 82.7501 }
    ]
  },
  {
    state: "Goa",
    type: "State",
    cities: [
      { name: "Panaji", isCapital: true, tier: "Capital", lat: 15.4909, lng: 73.8278 },
      { name: "Margao", isCapital: false, tier: "Major", lat: 15.2832, lng: 73.9862 },
      { name: "Vasco da Gama", isCapital: false, tier: "Major", lat: 15.3982, lng: 73.8113 },
      { name: "Mapusa", isCapital: false, tier: "Major", lat: 15.5937, lng: 73.8142 }
    ]
  },
  {
    state: "Gujarat",
    type: "State",
    cities: [
      { name: "Gandhinagar", isCapital: true, tier: "Capital", lat: 23.2156, lng: 72.6369 },
      { name: "Ahmedabad", isCapital: false, tier: "Major", lat: 23.0225, lng: 72.5714 },
      { name: "Surat", isCapital: false, tier: "Major", lat: 21.1702, lng: 72.8311 },
      { name: "Vadodara", isCapital: false, tier: "Major", lat: 22.3072, lng: 73.1812 }
    ]
  },
  {
    state: "Haryana",
    type: "State",
    cities: [
      { name: "Chandigarh", isCapital: true, tier: "Capital", lat: 30.7333, lng: 76.7794 },
      { name: "Gurugram", isCapital: false, tier: "Major", lat: 28.4595, lng: 77.0266 },
      { name: "Faridabad", isCapital: false, tier: "Major", lat: 28.4089, lng: 77.3178 },
      { name: "Panipat", isCapital: false, tier: "Major", lat: 29.3909, lng: 76.9635 }
    ]
  },
  {
    state: "Himachal Pradesh",
    type: "State",
    cities: [
      { name: "Shimla", isCapital: true, tier: "Capital", lat: 31.1048, lng: 77.1734 },
      { name: "Dharamshala", isCapital: false, tier: "Major", lat: 32.2190, lng: 76.3234 },
      { name: "Solan", isCapital: false, tier: "Major", lat: 30.9045, lng: 77.0967 },
      { name: "Mandi", isCapital: false, tier: "Major", lat: 31.7088, lng: 76.9320 }
    ]
  },
  {
    state: "Jharkhand",
    type: "State",
    cities: [
      { name: "Ranchi", isCapital: true, tier: "Capital", lat: 23.3441, lng: 85.3096 },
      { name: "Jamshedpur", isCapital: false, tier: "Major", lat: 22.8046, lng: 86.2029 },
      { name: "Dhanbad", isCapital: false, tier: "Major", lat: 23.7957, lng: 86.4304 },
      { name: "Bokaro Steel City", isCapital: false, tier: "Major", lat: 23.6693, lng: 86.1511 }
    ]
  },
  {
    state: "Karnataka",
    type: "State",
    cities: [
      { name: "Bengaluru", isCapital: true, tier: "Capital", lat: 12.9716, lng: 77.5946 },
      { name: "Mysuru", isCapital: false, tier: "Major", lat: 12.2958, lng: 76.6394 },
      { name: "Hubballi-Dharwad", isCapital: false, tier: "Major", lat: 15.3647, lng: 75.1240 },
      { name: "Mangaluru", isCapital: false, tier: "Major", lat: 12.9141, lng: 74.8560 }
    ]
  },
  {
    state: "Kerala",
    type: "State",
    cities: [
      { name: "Thiruvananthapuram", isCapital: true, tier: "Capital", lat: 8.5241, lng: 76.9366 },
      { name: "Kochi", isCapital: false, tier: "Major", lat: 9.9312, lng: 76.2673 },
      { name: "Kozhikode", isCapital: false, tier: "Major", lat: 11.2588, lng: 75.7804 },
      { name: "Thrissur", isCapital: false, tier: "Major", lat: 10.5276, lng: 76.2144 }
    ]
  },
  {
    state: "Madhya Pradesh",
    type: "State",
    cities: [
      { name: "Bhopal", isCapital: true, tier: "Capital", lat: 23.2599, lng: 77.4126 },
      { name: "Indore", isCapital: false, tier: "Major", lat: 22.7196, lng: 75.8577 },
      { name: "Jabalpur", isCapital: false, tier: "Major", lat: 23.1815, lng: 79.9864 },
      { name: "Gwalior", isCapital: false, tier: "Major", lat: 26.2183, lng: 78.1828 }
    ]
  },
  {
    state: "Maharashtra",
    type: "State",
    cities: [
      { name: "Mumbai", isCapital: true, tier: "Capital", lat: 19.0760, lng: 72.8777 },
      { name: "Pune", isCapital: false, tier: "Major", lat: 18.5204, lng: 73.8567 },
      { name: "Nagpur", isCapital: false, tier: "Major", lat: 21.1458, lng: 79.0882 },
      { name: "Nashik", isCapital: false, tier: "Major", lat: 19.9975, lng: 73.7898 }
    ]
  },
  {
    state: "Manipur",
    type: "State",
    cities: [
      { name: "Imphal", isCapital: true, tier: "Capital", lat: 24.8170, lng: 93.9368 },
      { name: "Thoubal", isCapital: false, tier: "Major", lat: 24.6392, lng: 94.0080 },
      { name: "Bishnupur", isCapital: false, tier: "Major", lat: 24.6095, lng: 93.7764 },
      { name: "Churachandpur", isCapital: false, tier: "Major", lat: 24.3335, lng: 93.6793 }
    ]
  },
  {
    state: "Meghalaya",
    type: "State",
    cities: [
      { name: "Shillong", isCapital: true, tier: "Capital", lat: 25.5788, lng: 91.8933 },
      { name: "Tura", isCapital: false, tier: "Major", lat: 25.5141, lng: 90.2024 },
      { name: "Jowai", isCapital: false, tier: "Major", lat: 25.4484, lng: 92.2030 },
      { name: "Nongpoh", isCapital: false, tier: "Major", lat: 25.9022, lng: 91.8809 }
    ]
  },
  {
    state: "Mizoram",
    type: "State",
    cities: [
      { name: "Aizawl", isCapital: true, tier: "Capital", lat: 23.7271, lng: 92.7176 },
      { name: "Lunglei", isCapital: false, tier: "Major", lat: 22.8886, lng: 92.7418 },
      { name: "Champhai", isCapital: false, tier: "Major", lat: 23.4573, lng: 93.3292 },
      { name: "Kolasib", isCapital: false, tier: "Major", lat: 24.2256, lng: 92.6777 }
    ]
  },
  {
    state: "Nagaland",
    type: "State",
    cities: [
      { name: "Kohima", isCapital: true, tier: "Capital", lat: 25.6751, lng: 94.1086 },
      { name: "Dimapur", isCapital: false, tier: "Major", lat: 25.9091, lng: 93.7266 },
      { name: "Mokokchung", isCapital: false, tier: "Major", lat: 26.3224, lng: 94.5135 },
      { name: "Tuensang", isCapital: false, tier: "Major", lat: 26.2654, lng: 94.8240 }
    ]
  },
  {
    state: "Odisha",
    type: "State",
    cities: [
      { name: "Bhubaneswar", isCapital: true, tier: "Capital", lat: 20.2961, lng: 85.8245 },
      { name: "Cuttack", isCapital: false, tier: "Major", lat: 20.4625, lng: 85.8830 },
      { name: "Rourkela", isCapital: false, tier: "Major", lat: 22.2604, lng: 84.8536 },
      { name: "Sambalpur", isCapital: false, tier: "Major", lat: 21.4669, lng: 83.9812 }
    ]
  },
  {
    state: "Punjab",
    type: "State",
    cities: [
      { name: "Chandigarh", isCapital: true, tier: "Capital", lat: 30.7333, lng: 76.7794 },
      { name: "Ludhiana", isCapital: false, tier: "Major", lat: 30.9010, lng: 75.8573 },
      { name: "Amritsar", isCapital: false, tier: "Major", lat: 31.6340, lng: 74.8723 },
      { name: "Jalandhar", isCapital: false, tier: "Major", lat: 31.3260, lng: 75.5762 }
    ]
  },
  {
    state: "Rajasthan",
    type: "State",
    cities: [
      { name: "Jaipur", isCapital: true, tier: "Capital", lat: 26.9124, lng: 75.7873 },
      { name: "Jodhpur", isCapital: false, tier: "Major", lat: 26.2389, lng: 73.0243 },
      { name: "Udaipur", isCapital: false, tier: "Major", lat: 24.5854, lng: 73.7125 },
      { name: "Kota", isCapital: false, tier: "Major", lat: 25.2138, lng: 75.8648 }
    ]
  },
  {
    state: "Sikkim",
    type: "State",
    cities: [
      { name: "Gangtok", isCapital: true, tier: "Capital", lat: 27.3389, lng: 88.6065 },
      { name: "Namchi", isCapital: false, tier: "Major", lat: 27.1656, lng: 88.3639 },
      { name: "Gyalshing", isCapital: false, tier: "Major", lat: 27.2895, lng: 88.2577 },
      { name: "Singtam", isCapital: false, tier: "Major", lat: 27.2345, lng: 88.4979 }
    ]
  },
  {
    state: "Tamil Nadu",
    type: "State",
    cities: [
      { name: "Chennai", isCapital: true, tier: "Capital", lat: 13.0827, lng: 80.2707 },
      { name: "Coimbatore", isCapital: false, tier: "Major", lat: 11.0168, lng: 76.9558 },
      { name: "Madurai", isCapital: false, tier: "Major", lat: 9.9252, lng: 78.1198 },
      { name: "Tiruchirappalli", isCapital: false, tier: "Major", lat: 10.7905, lng: 78.7047 }
    ]
  },
  {
    state: "Telangana",
    type: "State",
    cities: [
      { name: "Hyderabad", isCapital: true, tier: "Capital", lat: 17.3850, lng: 78.4867 },
      { name: "Warangal", isCapital: false, tier: "Major", lat: 17.9689, lng: 79.5941 },
      { name: "Nizamabad", isCapital: false, tier: "Major", lat: 18.6725, lng: 78.0941 },
      { name: "Karimnagar", isCapital: false, tier: "Major", lat: 18.4386, lng: 79.1288 }
    ]
  },
  {
    state: "Tripura",
    type: "State",
    cities: [
      { name: "Agartala", isCapital: true, tier: "Capital", lat: 23.8315, lng: 91.2868 },
      { name: "Udaipur (Tripura)", isCapital: false, tier: "Major", lat: 23.5333, lng: 91.4833 },
      { name: "Dharmanagar", isCapital: false, tier: "Major", lat: 24.3667, lng: 92.1667 },
      { name: "Kailashahar", isCapital: false, tier: "Major", lat: 24.3316, lng: 92.0033 }
    ]
  },
  {
    state: "Uttar Pradesh",
    type: "State",
    cities: [
      { name: "Lucknow", isCapital: true, tier: "Capital", lat: 26.8467, lng: 80.9462 },
      { name: "Noida", isCapital: false, tier: "Major", lat: 28.5355, lng: 77.3910 },
      { name: "Kanpur", isCapital: false, tier: "Major", lat: 26.4499, lng: 80.3319 },
      { name: "Varanasi", isCapital: false, tier: "Major", lat: 25.3176, lng: 82.9739 }
    ]
  },
  {
    state: "Uttarakhand",
    type: "State",
    cities: [
      { name: "Dehradun", isCapital: true, tier: "Capital", lat: 30.3165, lng: 78.0322 },
      { name: "Haridwar", isCapital: false, tier: "Major", lat: 29.9457, lng: 78.1642 },
      { name: "Haldwani", isCapital: false, tier: "Major", lat: 29.2183, lng: 79.5130 },
      { name: "Rudrapur", isCapital: false, tier: "Major", lat: 28.9845, lng: 79.4141 }
    ]
  },
  {
    state: "West Bengal",
    type: "State",
    cities: [
      { name: "Kolkata", isCapital: true, tier: "Capital", lat: 22.5726, lng: 88.3639 },
      { name: "Siliguri", isCapital: false, tier: "Major", lat: 26.7271, lng: 88.3953 },
      { name: "Durgapur", isCapital: false, tier: "Major", lat: 23.5204, lng: 87.3119 },
      { name: "Asansol", isCapital: false, tier: "Major", lat: 23.6739, lng: 86.9524 }
    ]
  },
  // Union Territories
  {
    state: "Andaman & Nicobar Islands",
    type: "UT",
    cities: [
      { name: "Sri Vijaya Puram (Port Blair)", isCapital: true, tier: "Capital", lat: 11.6234, lng: 92.7265 },
      { name: "Diglipur", isCapital: false, tier: "Major", lat: 13.2496, lng: 92.9806 },
      { name: "Mayabunder", isCapital: false, tier: "Major", lat: 12.9221, lng: 92.9041 },
      { name: "Car Nicobar", isCapital: false, tier: "Major", lat: 9.1670, lng: 92.7520 }
    ]
  },
  {
    state: "Chandigarh (UT)",
    type: "UT",
    cities: [
      { name: "Chandigarh", isCapital: true, tier: "Capital", lat: 30.7333, lng: 76.7794 },
      { name: "Manimajra", isCapital: false, tier: "Major", lat: 30.7155, lng: 76.8370 },
      { name: "Industrial Area Phase I", isCapital: false, tier: "Major", lat: 30.7037, lng: 76.8013 },
      { name: "Dhanas", isCapital: false, tier: "Major", lat: 30.7615, lng: 76.7438 }
    ]
  },
  {
    state: "Dadra & Nagar Haveli and Daman & Diu",
    type: "UT",
    cities: [
      { name: "Daman", isCapital: true, tier: "Capital", lat: 20.3974, lng: 72.8328 },
      { name: "Silvassa", isCapital: false, tier: "Major", lat: 20.2763, lng: 73.0083 },
      { name: "Vapi Corridor", isCapital: false, tier: "Major", lat: 20.3893, lng: 72.9106 },
      { name: "Diu", isCapital: false, tier: "Major", lat: 20.7144, lng: 70.9874 }
    ]
  },
  {
    state: "Delhi (NCT)",
    type: "UT",
    cities: [
      { name: "New Delhi", isCapital: true, tier: "Capital", lat: 28.6139, lng: 77.2090 },
      { name: "Okhla Industrial Area", isCapital: false, tier: "Major", lat: 28.5355, lng: 77.2732 },
      { name: "Narela Logistics Hub", isCapital: false, tier: "Major", lat: 28.8527, lng: 77.0929 },
      { name: "Dwarka", isCapital: false, tier: "Major", lat: 28.5921, lng: 77.0460 }
    ]
  },
  {
    state: "Jammu & Kashmir",
    type: "UT",
    cities: [
      { name: "Srinagar", isCapital: true, tier: "Capital", lat: 34.0837, lng: 74.7973 },
      { name: "Jammu", isCapital: false, tier: "Major", lat: 32.7266, lng: 74.8570 },
      { name: "Anantnag", isCapital: false, tier: "Major", lat: 33.7311, lng: 75.1487 },
      { name: "Udhampur", isCapital: false, tier: "Major", lat: 32.9160, lng: 75.1416 }
    ]
  },
  {
    state: "Ladakh",
    type: "UT",
    cities: [
      { name: "Leh", isCapital: true, tier: "Capital", lat: 34.1526, lng: 77.5771 },
      { name: "Kargil", isCapital: false, tier: "Major", lat: 34.5539, lng: 76.1349 },
      { name: "Nubra", isCapital: false, tier: "Major", lat: 34.6860, lng: 77.5673 },
      { name: "Dras", isCapital: false, tier: "Major", lat: 34.4328, lng: 75.7647 }
    ]
  },
  {
    state: "Lakshadweep",
    type: "UT",
    cities: [
      { name: "Kavaratti", isCapital: true, tier: "Capital", lat: 10.5593, lng: 72.6358 },
      { name: "Agatti", isCapital: false, tier: "Major", lat: 10.8532, lng: 72.1945 },
      { name: "Minicoy", isCapital: false, tier: "Major", lat: 8.2820, lng: 73.0470 },
      { name: "Andrott", isCapital: false, tier: "Major", lat: 10.8180, lng: 73.6810 }
    ]
  },
  {
    state: "Puducherry",
    type: "UT",
    cities: [
      { name: "Puducherry", isCapital: true, tier: "Capital", lat: 11.9416, lng: 79.8083 },
      { name: "Karaikal", isCapital: false, tier: "Major", lat: 10.9254, lng: 79.8380 },
      { name: "Mahe", isCapital: false, tier: "Major", lat: 11.7012, lng: 75.5335 },
      { name: "Yanam", isCapital: false, tier: "Major", lat: 16.7333, lng: 82.2167 }
    ]
  }
];

// Flat list with stable IDs for fast search & lookup
const ALL_CITIES = INDIA_STATES.flatMap((s) =>
  s.cities.map((c) => ({
    id: `${s.state.toLowerCase().replace(/[^a-z0-9]+/g, "-")}_${c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    name: c.name,
    state: s.state,
    stateType: s.type,
    isCapital: c.isCapital,
    tier: c.tier,
    lat: c.lat,
    lng: c.lng
  }))
);

// Fix duplicate lat/lng for Amaravati vs Vijayawada slightly so pins don't overlap on schematic map
const amaravati = ALL_CITIES.find((c) => c.name === "Amaravati");
if (amaravati) {
  amaravati.lat = 16.5730;
  amaravati.lng = 80.3575;
}
const apGroup = INDIA_STATES.find((s) => s.state === "Andhra Pradesh");
if (apGroup) {
  apGroup.cities[0].lat = 16.5730;
  apGroup.cities[0].lng = 80.3575;
}

module.exports = { INDIA_STATES, ALL_CITIES };
