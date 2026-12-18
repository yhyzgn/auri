<h1 align="center">
  <img src="docs/images/auri.png" alt="Auri · códigos de verificación temporales en el navegador. La página de inicio clara muestra el nombre del sitio, el código y la cuenta atrás." width="100%" />
</h1>

<p align="center">Auri es una extensión de navegador para la autenticación en dos pasos. Genera códigos en tu dispositivo, funciona sin conexión y no requiere una contraseña maestra.</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/auri/nhhjmpknnnhjobdflpeleniacedkmgea"><img src="docs/images/chrome-web-store.png" alt="Instalar Auri desde Chrome Web Store" width="206" height="58" /></a>
  &nbsp;&nbsp;
  <img src="docs/images/edge-addons-unavailable.svg" alt="Tienda de complementos de Microsoft Edge: aún no disponible" width="206" height="58" />
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> · <strong>Español</strong> ·
  <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">La documentación está disponible en estos idiomas. La interfaz de la extensión solo está disponible en chino simplificado e inglés y, de forma predeterminada, sigue el idioma del navegador.</p>

<p align="center">
  <a href="https://github.com/yhyzgn/auri/releases"><strong>Descargar Auri</strong></a> ·
  <a href="CHANGELOG.md">Registro de cambios</a> ·
  <a href="SUPPORT.md">Ayuda</a>
</p>

<p align="center">
  <a href="docs/images/settings.png"><img src="docs/images/settings.png" alt="Importación y copias de seguridad: combina archivos JSON o TXT, exporta claves, crea copias cifradas remotas o restaura una copia." width="408" /></a>
  <a href="docs/images/qr.png"><img src="docs/images/qr.png" alt="Añadir mediante QR: selecciona el código QR de una página y comprueba el nombre de la clave y los parámetros antes de guardarla." width="408" /></a>
</p>

## Instalación

Instala Auri desde [Chrome Web Store](https://chromewebstore.google.com/detail/auri/nhhjmpknnnhjobdflpeleniacedkmgea) para recibir automáticamente las actualizaciones aprobadas. Auri aún no está publicado en la tienda de complementos de Edge; quienes usen Edge pueden instalarlo manualmente con los pasos siguientes. Mientras la tienda revisa una versión, puede que haya una versión más reciente en GitHub.

1. En **Assets** de [GitHub Releases](https://github.com/yhyzgn/auri/releases), descarga el paquete cuyo nombre termina en `-chrome.zip` y descomprímelo en una carpeta que vayas a conservar. No elijas `Source code`.
2. En Chrome 124 o posterior, abre `chrome://extensions` y activa «Developer mode». En Microsoft Edge, abre `edge://extensions`.
3. Haz clic en «Load unpacked» y selecciona la carpeta que contiene `manifest.json`. Fija Auri a la barra de herramientas para abrirlo fácilmente al iniciar sesión.

**No desinstales Auri para actualizarlo.** Primero haz una copia de seguridad de tus claves, descomprime la nueva versión en la misma carpeta y haz clic en el botón de recarga de Auri en la página de administración de extensiones. Al desinstalar la extensión se eliminan las claves locales.

<details>
<summary>¿No encuentras el paquete de instalación? Compílalo desde el código fuente</summary>

Instala Node.js 22+ y Bun 1.3.14+, y ejecuta lo siguiente desde la raíz del proyecto:

```sh
bun install --frozen-lockfile
bun run build
```

Carga la carpeta `.output/chrome-mv3/` siguiendo los pasos anteriores.

</details>

### Pasar de una versión de desarrollo a la versión de la tienda

Los distintos ID de extensión tienen almacenamiento local y datos de sincronización independientes. Si la versión de desarrollo y la de la tienda tienen ID diferentes, instalar la segunda no transfiere las claves automáticamente. Exporta JSON desde la versión antigua, instala la versión de la tienda e importa el archivo allí. Comprueba que las claves y los códigos sean correctos antes de eliminar la versión anterior. El archivo contiene claves sin cifrar: no lo compartas y elimínalo de forma segura cuando ya no lo necesites.

## Añadir el primer código de verificación

Activa la autenticación en dos pasos en los ajustes de seguridad del sitio y elige usar una aplicación de autenticación. Cuando el sitio muestre un código QR:

1. Abre Auri, haz clic en el engranaje de la esquina superior derecha y ve a «Keys» → «Add key».
2. Haz clic en «Scan QR code on page» y arrastra el cursor para seleccionar todo el código QR, incluido el margen blanco que lo rodea. Si el sitio solo proporciona una clave en texto, también puedes introducirla manualmente.
3. Comprueba el nombre y la nota, y haz clic en «Save key». Vuelve al sitio e introduce el código de verificación que genera Auri para completar la vinculación.

Guarda los códigos de recuperación que proporciona el sitio en un lugar seguro. Eliminar una clave de Auri no desactiva la autenticación en dos pasos del sitio.

**¿Ya usas otra aplicación de autenticación?** Ve a «Settings» → «Backup» → «Import keys» y selecciona un archivo Auri JSON o Authenticator TXT. Auri omite los duplicados y conserva las claves existentes. Cuando confirmes que puedes iniciar sesión, elimina la aplicación de autenticación anterior.

## Introducir un código al iniciar sesión

En la página de inicio de sesión, haz clic en el campo del código de verificación, abre Auri y haz clic en el código correspondiente. Si no se puede completar el campo directamente, Auri copia el código al portapapeles para que puedas pegarlo manualmente.

Auri muestra primero las claves del sitio actual. Si no hay coincidencias, muestra todas las claves. **Antes de completar un campo, comprueba la dirección en la barra del navegador**; no confíes en el sitio solo por su nombre o icono.

### Ayudar a Auri a reconocer sitios habituales

De forma predeterminada, Auri identifica los sitios a partir del nombre de la clave. Por ejemplo, una clave llamada `Aliyun` puede coincidir con `signin.aliyun.com`. Si no se reconoce un sitio, ve a «Settings» → «Keys», selecciona la entrada correspondiente y escribe los dominios en «Website domains», uno por línea:

```text
example.com
*.example.com
```

La primera línea coincide con `example.com`; la segunda, con subdominios como `login.example.com`. Una vez introducidas, Auri solo filtra según estas reglas. Para ver siempre todas las claves, desactiva «Automatically filter by current site» en «Settings» → «Prefs».

## Formatos compatibles y límites

- Códigos TOTP basados en tiempo, con SHA-1, SHA-256 o SHA-512, de 6 u 8 dígitos y con períodos de 1 a 300 segundos. Usa los parámetros que indique el sitio.
- El escaneo QR admite códigos de configuración estándar `otpauth://totp/`, no enlaces web normales, códigos HOTP basados en contador ni códigos QR de migración de formatos propietarios.
- La importación admite Auri JSON o Authenticator TXT en UTF-8 con una URL TOTP por línea. Un JSON cualquiera exportado por otra aplicación no es una copia de Auri. El archivo no puede superar 1 MiB y la lista puede contener hasta 1.000 claves. Auri valida toda la importación antes de guardar; si una entrada no es válida, no se importa solo una parte.

## Idioma de la interfaz

De forma predeterminada, Auri sigue el idioma de la interfaz del navegador: muestra chino simplificado si el navegador está en chino y, en los demás casos, inglés. Puedes elegir «Use browser language», «Chinese (Simplified)» o «English» en «Settings» → «Prefs» → «Language». La elección solo se guarda en el dispositivo actual y no se sincroniza con las claves.

## Copias de seguridad y cambio de dispositivo

Ve a «Settings» → «Backup». Si solo vas a cambiar de ordenador, se recomienda elegir «Export to device» → «Export JSON» y, después, «Import keys» en el nuevo ordenador. Así conservarás los nombres, las notas y las reglas de sitios, sin reemplazar las claves que ya haya en el nuevo ordenador.

| Lo que quieres hacer | Opción |
| --- | --- |
| Añadir claves a la lista existente | **Import keys** y elegir Auri JSON o Authenticator TXT |
| Pasar a otra aplicación de autenticación | **Export TXT**: una URL `otpauth://totp/` por línea, sin reglas de sitios |
| Reemplazar todas las claves con un JSON guardado localmente | **Restore backup**; haz una copia de seguridad de la lista actual antes de confirmar |
| Guardar una copia cifrada en tu propio almacenamiento en la nube o repositorio | **Remote backup** y elegir Google Drive, WebDAV o un repositorio Git |
| Sincronizar claves y preferencias entre dispositivos con la misma cuenta del mismo navegador | **Browser sync**; es independiente de las copias remotas manuales, como se explica a continuación |

**Los archivos JSON y TXT exportados no están cifrados.** Quien obtenga uno puede generar códigos de verificación. Guárdalos con cuidado; no compartas los archivos ni los subas a repositorios públicos.

### Copias de seguridad remotas

Elige una ubicación de copia, establece una contraseña de copia de seguridad de entre 12 y 256 caracteres en «Backup passphrase» y haz clic en «Encrypt and back up». Auri cifra los datos localmente antes de subirlos; no hay sincronización automática. Recuerda crear una nueva copia después de añadir o modificar claves. Las copias remotas manuales y la sincronización del navegador son funciones independientes: no comparten ni la contraseña ni el espacio de sincronización.

Al cambiar de dispositivo, elige la ubicación original de la copia, introduce la contraseña original y haz clic en «Restore from remote backup». Tras confirmarlo, la copia **reemplazará todas las claves locales**. Auri no guarda la contraseña de la copia; si la olvidas, no podrás descifrarla. Guárdala por separado.

### Sincronización del navegador

Desde la versión 0.6.0, la sincronización del navegador confía en la cuenta del navegador y en su proveedor; consulta los detalles a continuación.

- **Requisitos**: solo funciona con el mismo navegador (Chrome o Edge), la misma cuenta de navegador y el mismo ID de extensión, y cuando está activada la sincronización de extensiones integrada en el navegador. Chrome y Edge no se sincronizan entre sí, y los distintos ID de extensión no comparten datos. Una vez que un dispositivo existente haya subido sus datos de sincronización, no tendrá que estar conectado ni responder para que se incorpore otro dispositivo.
- **Cómo activarla y actualizar**: activa la sincronización de extensiones del navegador y «Browser sync» en «Settings» → «Prefs» en un dispositivo que tenga tus claves. Los dispositivos que ya tienen claves deben activarla expresamente. Tras actualizar a 0.6.0, acepta el aviso de uso de datos renovado en cada dispositivo antes de que se reanude la sincronización. Un perfil nuevo y vacío se incorpora automáticamente después de aceptar el aviso y cuando estén disponibles los datos que subió el dispositivo actualizado; el dispositivo de origen no necesita estar conectado ni responder. Un perfil nuevo no puede descifrar los datos antiguos de la nube que solo estén cifrados: actualiza primero un dispositivo que tenga las claves, acepta el aviso, activa la sincronización y espera a que se suban. Actualiza todos los dispositivos. La actualización conserva las claves locales y las copias manuales cifradas; no desinstales Auri.
- **Qué se sincroniza**: las entradas de claves (nombre, nota, dominios coincidentes y parámetros del código), además de las preferencias de tema, diseño compacto y filtrado automático. No se sincronizan el idioma de la interfaz, las ubicaciones de copia de seguridad, los permisos, las credenciales ni los registros de consentimiento de uso de datos.
- **Lectura y confianza**: la sincronización del navegador transmite entradas de claves legibles —incluidos nombres, notas, dominios coincidentes y parámetros del código— y las preferencias de tema, diseño compacto y filtrado a través del servicio de sincronización del navegador. Google (Chrome) o Microsoft (Edge) puede acceder a estos datos. Auri no añade cifrado a los datos de sincronización; la compresión o codificación no es cifrado. Esto describe los datos sincronizados, no afirma que el tráfico de red hasta el proveedor esté desprotegido. No se usa una contraseña adicional de sincronización de Auri. La cuenta del navegador y el proveedor son el límite de confianza; esto no protege frente a una cuenta comprometida ni frente al acceso o manipulación del proveedor. Protege la cuenta, especialmente en equipos compartidos. Las ubicaciones de copia, los permisos, las credenciales, el idioma y el consentimiento no se sincronizan.
- **Demoras y límites**: la sincronización depende del servicio del navegador y puede demorarse; los dispositivos sin conexión reciben los cambios cuando vuelven a conectarse. El espacio de sincronización del navegador tiene un límite de 102.400 bytes (unos 100 KB), un máximo de 8.192 bytes por elemento y 512 elementos. Si se superan estos límites, Auri pausará la sincronización y mostrará un error; no truncará los datos ni revertirá los cambios ya realizados.
- **Desactivación y revocación**: al desactivar la sincronización del navegador en el dispositivo, se detienen las sincronizaciones posteriores, pero se conservan los datos locales y las copias ya subidas a la nube, y no se eliminan los datos de otros dispositivos. La sincronización no es una copia de seguridad y no permite revocar inmediatamente otros dispositivos ya incorporados. Para revocar el acceso, vuelve a configurar la autenticación en dos pasos en el sitio correspondiente y administra la cuenta de sincronización del navegador o borra sus datos de sincronización.

<details>
<summary>¿Cómo se configura Google Drive, WebDAV o un repositorio Git?</summary>

**Google Drive**

1. Activa Drive API en Google Cloud y configura la pantalla de consentimiento de OAuth. Si la aplicación está en fase de pruebas, añade tu cuenta de Google como usuario de prueba.
2. Crea un cliente OAuth de tipo «Web application». Copia la URL de redirección que aparece en «How do I set up Google Drive?» de Auri, completa y sin quitar la `/` final, en la lista de URI de redirección autorizadas.
3. Introduce el ID de cliente en Auri e inicia sesión para autorizarlo. La copia se guarda en una carpeta exclusiva de la aplicación. Al cambiar de dispositivo, usa la misma cuenta de Google y el mismo proyecto de Cloud, y registra la URL de redirección que muestra el nuevo dispositivo.

**WebDAV**

Introduce la URL HTTPS completa, incluido el nombre del archivo, el nombre de usuario y una contraseña de aplicación; por ejemplo, `https://cloud.example.com/backups/auri-backup.json`. Crea antes el directorio. El servidor debe admitir GET, PUT y ETag fuerte para comprobar que el archivo no ha cambiado antes de actualizarlo.

**GitHub o GitLab**

Se recomienda usar un repositorio privado. Introduce la URL HTTPS del repositorio, una rama existente y la ruta del archivo de copia; los valores predeterminados son la rama `main` y `auri-backup.json`. El token de GitHub necesita permisos de lectura y escritura de Contents en el repositorio de destino. En GitLab puedes usar un token `api` limitado a ese proyecto. Cada copia crea un nuevo commit; las versiones anteriores permanecen en el historial del repositorio.

</details>

## Privacidad y seguridad

- **Almacenamiento local**: desde la versión 0.4.1, Auri cifra con AES-256-GCM la lista de claves y las ubicaciones de copia que elijas guardar. Tras actualizar desde la versión 0.4.0, abre la extensión y acepta el nuevo aviso de privacidad para completar la migración. El navegador descifra los datos automáticamente; quien pueda usar tu navegador aún puede ver y exportar las claves.
- **Sincronización del navegador**: al activarla o cuando se incorpora un dispositivo nuevo tras aceptar el aviso, Auri transmite claves legibles, nombres, notas, dominios coincidentes, parámetros del código y preferencias de visualización mediante el servicio de sincronización de extensiones del navegador. Google (Chrome) o Microsoft (Edge) puede acceder a esos datos. Auri no añade cifrado a los datos de sincronización; la compresión o codificación no es cifrado. Esto describe los datos sincronizados, no la seguridad del tráfico de red. `storage` y `alarms` se usan para la sincronización. El proceso en segundo plano guarda preferencias y gestiona la sincronización, pero no lee el contenido de las páginas. Consulta la [política de privacidad](https://yhyzgn.github.io/auri/privacy.en.html).
- **Escaneo de códigos QR en páginas web**: al seleccionar una zona, el navegador captura temporalmente la página visible. Auri solo reconoce la zona seleccionada y no guarda ni sube la captura de pantalla.
- **Iconos de sitios**: Auri solicita los iconos al sitio correspondiente. El sitio puede ver tu dirección IP y la hora de la solicitud; esta no incluye claves ni códigos de verificación.
- **Portapapeles**: otras aplicaciones o el historial del portapapeles pueden conservar los códigos copiados.
- **Copias remotas**: no necesitas configurar copias remotas para generar códigos de verificación. Puedes quitar la autorización en «Settings» → «Access»; esto no elimina los archivos remotos.
- **La sincronización no es una copia de seguridad**: la sincronización del navegador mantiene los datos coherentes entre dispositivos de la misma cuenta del navegador. Conserva también una exportación sin conexión o una copia remota manual, así como los códigos de recuperación del sitio. La sincronización del navegador no requiere una contraseña maestra ni una contraseña de sincronización adicional; las copias remotas manuales siguen usando la contraseña que establezcas por separado.

La [política de privacidad completa](https://yhyzgn.github.io/auri/privacy.en.html) también se puede consultar sin conexión en «Settings» → «About».

## Problemas habituales

- **El sitio rechaza los códigos:** Activa la fecha y hora automáticas del dispositivo y comprueba el algoritmo, los dígitos y el período indicados por el sitio. Espera al siguiente código y vuelve a intentarlo; no elimines la aplicación de autenticación original antes de iniciar sesión correctamente.
- **No comienza el escaneo QR:** Abre la página web normal que contiene el QR de configuración y después Auri desde la barra de herramientas. No se pueden escanear páginas internas del navegador, páginas de extensiones ni otras páginas protegidas. Selecciona todo el código y el margen en blanco. Esc cancela la selección.
- **No se introduce el código:** Haz clic primero en el campo deseado y abre Auri desde la barra de herramientas. No se pueden completar campos dentro de marcos de otro origen o Shadow DOM cerrados. Si falla, pega manualmente el código copiado. La coincidencia de sitios solo filtra la lista; no controla el acceso.
- **Un dispositivo nuevo no recibe las claves:** Comprueba que ambos usan el mismo navegador, cuenta e ID de extensión, y que la sincronización de extensiones está activada. Actualiza todos los dispositivos a 0.6.0 y acepta el aviso renovado antes de reanudar la sincronización. En el dispositivo que tiene tus claves, activa «Settings» → «Prefs» → «Browser sync» y espera a que se suban los datos; un perfil nuevo y vacío se incorpora tras aceptar el aviso aunque el dispositivo de origen esté desconectado. Un perfil nuevo no puede leer datos antiguos de la nube que solo estén cifrados. No desinstales Auri: la actualización conserva las claves locales y las copias manuales cifradas.
- **Falla el almacenamiento o no se guarda un cambio:** Cierra y vuelve a abrir Auri para cargar los datos actuales. No lo desinstales y reinstales para resolver el problema: podrías borrar permanentemente las claves locales. Si hace falta, usa una copia guardada por separado o los códigos de recuperación del sitio.

## Ayuda y comentarios

Si tienes algún problema, consulta la [ayuda](SUPPORT.md). Al enviar comentarios, oculta las claves, los códigos de verificación y los códigos QR; no adjuntes archivos de copia de seguridad. Para informar de un problema de seguridad, ponte en contacto de forma privada siguiendo la [guía para informar de vulnerabilidades](SECURITY.md).

[Licencia MIT](LICENSE) · [Avisos de licencias de terceros](public/third-party-notices.txt)
