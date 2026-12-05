# Namaz Vakti APK'sını derler: bash derle.sh
# Gerekenler: C:\Users\Cowealthy\android-araclar (JDK 17 + Android SDK 34)
# İmza anahtarı: imza/ klasöründe (git'e girmez). Aynı anahtar kullanılmazsa telefon güncellemeyi kabul etmez!
set -e
cd "$(dirname "$0")"
SURUM_KODU=$(grep -o 'SURUM_KODU=[0-9]*' surum.txt | cut -d= -f2)
SURUM_ADI=$(grep -o 'SURUM_ADI=[0-9.]*' surum.txt | cut -d= -f2)
A=/c/Users/Cowealthy/android-araclar
J=$A/jdk/bin
BT=$A/sdk/build-tools/34.0.0
PLAT=$A/sdk/platforms/android-34/android.jar
export JAVA_HOME='C:\Users\Cowealthy\android-araclar\jdk'
export PATH="$J:$PATH"
rm -rf build/apk && mkdir -p build/apk/gen build/apk/sinif build/apk/dex
echo "1) Kaynaklar"
"$BT/aapt2.exe" compile --dir android/res -o build/apk/res.zip
"$BT/aapt2.exe" link -o build/apk/ham.apk -I "$PLAT" --manifest android/AndroidManifest.xml -A android/assets \
  --java build/apk/gen build/apk/res.zip --min-sdk-version 24 --target-sdk-version 34 \
  --version-code "$SURUM_KODU" --version-name "$SURUM_ADI"
echo "2) Java"
"$J/javac.exe" -encoding UTF-8 -source 11 -target 11 -nowarn -Xlint:-options -classpath "$PLAT" -d build/apk/sinif \
  $(find android/src build/apk/gen -name '*.java')
echo "3) Dex"
"$BT/d8.bat" --release --min-api 24 --lib "$PLAT" --output build/apk/dex $(find build/apk/sinif -name '*.class')
cp build/apk/ham.apk build/apk/dexli.apk
python -c "import zipfile,sys; z=zipfile.ZipFile('build/apk/dexli.apk','a'); z.write('build/apk/dex/classes.dex','classes.dex'); z.close()"
echo "4) Hizala ve imzala"
"$BT/zipalign.exe" -p -f 4 build/apk/dexli.apk build/apk/hizali.apk
if [ ! -f imza/anahtar.jks ]; then
  mkdir -p imza
  SIFRE=$(python -c "import secrets; print(secrets.token_urlsafe(18))")
  echo "$SIFRE" > imza/sifre.txt
  "$J/keytool.exe" -genkeypair -keystore imza/anahtar.jks -alias namazvakti -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$SIFRE" -keypass "$SIFRE" -dname "CN=Namaz Vakti, O=enesozkayaa, C=TR" >/dev/null 2>&1
  echo "   Yeni imza anahtarı oluşturuldu: imza/anahtar.jks (SAKLA!)"
fi
"$BT/apksigner.bat" sign --ks imza/anahtar.jks --ks-pass file:imza/sifre.txt \
  --out build/namaz-vakti.apk build/apk/hizali.apk
"$BT/apksigner.bat" verify build/namaz-vakti.apk
ls -la build/namaz-vakti.apk
echo "APK HAZIR: build/namaz-vakti.apk ($SURUM_ADI)"
# İndirme sayfası için kopyala (GitHub Pages: enesozkayaa.github.io/namaz-vakti/namaz-vakti.apk)
cp build/namaz-vakti.apk namaz-vakti.apk
printf '{"surum":"%s","kod":%s}\n' "$SURUM_ADI" "$SURUM_KODU" > surum.json
echo "Siteye kopyalandı: namaz-vakti.apk"
