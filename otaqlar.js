// Saytın bütün dəyişən məlumatı buradadır. Dəyişəndən sonra serveri yenidən başladın.
globalThis.SAYT = {
  // WhatsApp nömrəsi: yalnız rəqəm, ölkə kodu ilə. Məsələn "994501234567".
  // Boş qalsa, WhatsApp açılır və kimə göndəriləcəyini soruşur.
  nomre: "",
  // Otaqlar və qiymətlər nümunədir. "id" sonradan dəyişməsin: bronlar ona bağlıdır.
  otaqlar: [
    {id: "nene", ad: "Nənənin otağı", boyuk: 2, usaq: 1, qiymet: 80, m: "Çarpayının yanında uşaq yeri var.",
     s: '<rect x="70" y="50" width="160" height="120" rx="18"/><path d="M123 50v120M177 50v120M70 90h160M70 130h160"/><path d="M150 93l20 17-20 17-20-17z" fill="#FBF1E0"/>'},
    {id: "balaca", ad: "Balacalar otağı", boyuk: 2, usaq: 2, qiymet: 110, m: "Uşaqların öz çarpayısı var.",
     s: '<path d="M60 60v115M240 95v80M60 150h180M60 115h180v35H60z"/><rect x="74" y="84" width="54" height="31" rx="12" fill="#FBF1E0"/>'},
    {id: "boyuk", ad: "Böyük otaq", boyuk: 4, usaq: 3, qiymet: 150, m: "Nənə və baba da gəlsin.",
     s: '<path d="M100 92h92c16 24 18 74-10 84h-72c-28-10-26-60-10-84zM116 92c2-26 58-26 60 0M197 112c32-12 38 42 2 44M92 128c-26-2-22-26-40-30"/><circle cx="146" cy="60" r="8" fill="#FBF1E0"/>'}
  ]
};
