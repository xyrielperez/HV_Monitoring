package main

import (
	"archive/zip"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hkdf"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"time"

	qr "github.com/skip2/go-qrcode"
)

const port = "8765"
const app = "https://xyrielperez.github.io"
const chunk = 2 << 20

var secret = make([]byte, 16)
var root string
var busy = make(chan bool, 1)
var safe = regexp.MustCompile(`^[A-Za-z0-9_-]{1,90}/[A-Za-z0-9_-]{1,140}\.(txt|jpg|webm|mp4)$`)
var invalid = fmt.Errorf("invalid transfer")

func unpack(path, dir string) error {
	z, err := zip.OpenReader(path)
	if err != nil {
		return err
	}
	defer z.Close()
	if len(z.File) == 0 || len(z.File) > 65534 {
		return invalid
	}
	seen := map[string]bool{}
	for _, f := range z.File {
		name := f.Name
		if !safe.MatchString(name) || !filepath.IsLocal(filepath.FromSlash(name)) || !f.Mode().IsRegular() || f.Method != zip.Store || f.UncompressedSize64 != f.CompressedSize64 {
			return invalid
		}
		folder := strings.Split(name, "/")[0]
		seen[folder] = seen[folder] || strings.HasSuffix(name, "/Parcel.txt")
		if err := os.MkdirAll(filepath.Join(dir, folder), 0700); err != nil {
			return err
		}
		src, err := f.Open()
		if err != nil {
			return err
		}
		out, err := os.OpenFile(filepath.Join(dir, filepath.FromSlash(name)), os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
		if err != nil {
			src.Close()
			return err
		}
		_, err = io.Copy(out, src)
		src.Close()
		closeErr := out.Close()
		if err != nil {
			return err
		}
		if closeErr != nil {
			return closeErr
		}
	}
	for _, ok := range seen {
		if !ok {
			return invalid
		}
	}
	return nil
}

var manila = time.FixedZone("PHT", 8*60*60)

func uploadStamp(t time.Time) string {
	return t.In(manila).Format("2006-01-02_15-04-05_PHT")
}
func logUpload(dir string, t time.Time) error {
	f, err := os.OpenFile(filepath.Join(dir, "Uploads.txt"), os.O_WRONLY|os.O_APPEND|os.O_CREATE, 0600)
	if err != nil {
		return err
	}
	_, err = fmt.Fprintln(f, t.In(manila).Format("2006-01-02 15:04:05 MST"))
	closeErr := f.Close()
	if err != nil {
		return err
	}
	return closeErr
}

func receive(r io.Reader) (string, string, error) {
	header := make([]byte, 20)
	if _, err := io.ReadFull(r, header); err != nil {
		return "", "", invalid
	}
	remaining := int64(binary.BigEndian.Uint32(header[16:]))
	if remaining == 0 {
		return "", "", invalid
	}
	key, err := hkdf.Key(sha256.New, secret, header[:16], "ParcelGuard-v1", 48)
	if err != nil {
		return "", "", err
	}
	block, err := aes.NewCipher(key[:16])
	if err != nil {
		return "", "", err
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		return "", "", err
	}
	tmp, err := os.MkdirTemp(root, ".incoming-")
	if err != nil {
		return "", "", err
	}
	defer os.RemoveAll(tmp)
	path := filepath.Join(tmp, "Backup.zip")
	file, err := os.Create(path)
	if err != nil {
		return "", "", err
	}
	defer file.Close()
	hash := sha256.New()
	buf := make([]byte, chunk+aead.Overhead())
	for i := uint32(0); remaining > 0; i++ {
		nonce := make([]byte, 12)
		binary.BigEndian.PutUint32(nonce[8:], i)
		n := min(remaining, chunk)
		data := buf[:n+int64(aead.Overhead())]
		if _, err = io.ReadFull(r, data); err != nil {
			return "", "", invalid
		}
		plain, err := aead.Open(data[:0], nonce, data, header)
		if err != nil {
			return "", "", invalid
		}
		if _, err = file.Write(plain); err != nil {
			return "", "", err
		}
		hash.Write(plain)
		remaining -= n
	}
	if n, err := r.Read(buf[:1]); n != 0 || err != io.EOF {
		return "", "", invalid
	}
	if err = file.Close(); err != nil {
		return "", "", err
	}
	suffix := "-" + hex.EncodeToString(hash.Sum(nil)[:16])
	var name string
	matches, err := os.ReadDir(root)
	if err != nil {
		return "", "", err
	}
	duplicate := false
	for _, m := range matches {
		if !m.IsDir() || !strings.HasSuffix(m.Name(), suffix) {
			continue
		}
		filename := "Backup.zip"
		prefix := strings.TrimSuffix(m.Name(), suffix)
		if strings.HasSuffix(prefix, "_PHT") {
			filename = "Uploaded-" + prefix + ".zip"
		}
		old, err := os.Open(filepath.Join(root, m.Name(), filename))
		if err != nil {
			continue
		}
		check := sha256.New()
		_, err = io.Copy(check, old)
		old.Close()
		if err == nil && hmac.Equal(hash.Sum(nil), check.Sum(nil)) {
			name = m.Name()
			duplicate = true
			break
		}
	}
	if !duplicate {
		if err := unpack(path, tmp); err != nil {
			return "", "", err
		}
		uploaded := time.Now()
		stamp := uploadStamp(uploaded)
		name = stamp + suffix
		if err := os.Rename(path, filepath.Join(tmp, "Uploaded-"+stamp+".zip")); err != nil {
			return "", "", err
		}
		if err := logUpload(tmp, uploaded); err != nil {
			return "", "", err
		}
		if err := os.Rename(tmp, filepath.Join(root, name)); err != nil {
			return "", "", err
		}
	} else if err := logUpload(filepath.Join(root, name), time.Now()); err != nil {
		return "", "", err
	}
	mac := hmac.New(sha256.New, key[16:])
	mac.Write([]byte(name))
	return name, hex.EncodeToString(mac.Sum(nil)), nil
}

const page = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>ParcelGuard PC</title><style>body{font:17px/1.5 system-ui;background:#112540;color:#172843;padding:5%}main{max-width:640px;margin:auto;background:white;border-radius:18px;padding:24px;overflow-wrap:anywhere}button{padding:12px;background:#007d70;color:white;border:0;border-radius:8px}img,input{display:block;max-width:100%;margin:12px auto}code{font-size:16px}</style><main><h2>ParcelGuard · Windows receiver</h2>`
const manual = page + `<p>Choose the encrypted .pg file saved by ParcelGuard during this PC session. Never enter your pairing code here.</p><input type=file id=file><button id=send>Upload to this PC</button><p id=state></p><script>
document.getElementById('send').onclick=function(){
const f=document.getElementById('file').files[0],s=document.getElementById('state')
if(!f||!f.name.endsWith('.pg')){s.textContent='Choose a .pg transfer file.';return}
this.disabled=true
const x=new XMLHttpRequest()
x.open('POST','/receive')
x.upload.onprogress=e=>s.textContent=Math.round(e.loaded/f.size*100)+'% sent'
x.onload=()=>s.textContent=x.status===200?'Received. Confirm the folder in the PC window.':'Upload failed. Check the PC window and pairing session.'
x.onerror=()=>s.textContent='Connection failed.'
x.onloadend=()=>this.disabled=false
x.send(f)
}</script></main>`

func main() {
	if err := run(); err != nil {
		fmt.Println("Receiver stopped:", err)
		fmt.Println("Press Enter to close.")
		fmt.Scanln()
	}
}
func run() error {
	rand.Read(secret)
	home, err := os.UserHomeDir()
	if err != nil {
		return err
	}
	root = filepath.Join(home, "HV Monitoring")
	if err = os.MkdirAll(root, 0700); err != nil {
		return err
	}
	addresses, err := net.InterfaceAddrs()
	if err != nil {
		return err
	}
	dash := page + "<p>Connect your phone to the same private Wi-Fi. In ParcelGuard, tap <b>Export &amp; Upload to PC</b> and scan the QR for your Wi-Fi address. Keep the receiver window open. Pair again after restarting it.</p>"
	listeners := []net.Listener{}
	for _, addr := range addresses {
		network, ok := addr.(*net.IPNet)
		if !ok || network.IP.To4() == nil || !network.IP.IsPrivate() {
			continue
		}
		ip := network.IP.String()
		endpoint := ip + ":" + port
		ln, err := net.Listen("tcp4", endpoint)
		if err != nil {
			continue
		}
		listeners = append(listeners, ln)
		token := hex.EncodeToString(secret)
		png, err := qr.Encode("PG1:"+ip+":"+token, qr.Medium, 260)
		if err != nil {
			return err
		}
		dash += "<hr><b>PC address: " + ip + "</b><img alt='Pair this PC' src='data:image/png;base64," + base64.StdEncoding.EncodeToString(png) + "'><code>Pairing code: " + token + "</code><p>Manual transfer: http://" + endpoint + "/</p>"
		fmt.Println("Wi-Fi receiver:", endpoint)
		handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			remote, _, _ := net.SplitHostPort(r.RemoteAddr)
			if r.Host != endpoint || !network.Contains(net.ParseIP(remote)) {
				http.Error(w, "LAN only", 403)
				return
			}
			w.Header().Set("Cache-Control", "no-store")
			origin := r.Header.Get("Origin")
			if origin == app {
				w.Header().Set("Access-Control-Allow-Origin", app)
				w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
				w.Header().Set("Access-Control-Allow-Headers", "content-type")
				w.Header().Set("Access-Control-Allow-Private-Network", "true")
			} else if origin != "" && origin != "http://"+endpoint {
				http.Error(w, "Origin denied", 403)
				return
			}
			if r.Method == "GET" && r.URL.Path == "/" {
				w.Header().Set("Content-Type", "text/html; charset=utf-8")
				io.WriteString(w, manual)
				return
			}
			if r.URL.Path != "/receive" {
				http.NotFound(w, r)
				return
			}
			if r.Method == "OPTIONS" {
				w.WriteHeader(204)
				return
			}
			if r.Method != "POST" {
				http.Error(w, "POST required", 405)
				return
			}
			select {
			case busy <- true:
				defer func() { <-busy }()
			default:
				http.Error(w, "Busy", 409)
				return
			}
			name, proof, err := receive(r.Body)
			if err != nil {
				fmt.Println("Upload rejected:", err)
				http.Error(w, "Transfer rejected", 400)
				return
			}
			fmt.Println("Saved or already present:", filepath.Join(root, name))
			w.Header().Set("Content-Type", "application/json")
			json.NewEncoder(w).Encode(map[string]string{"name": name, "proof": proof})
		})
		server := &http.Server{Handler: handler, ReadHeaderTimeout: 10 * time.Second, ReadTimeout: 45 * time.Minute, IdleTimeout: 30 * time.Second}
		go server.Serve(ln)
	}
	if len(listeners) == 0 {
		return fmt.Errorf("connect to a private IPv4 Wi-Fi network and check that port 8765 is available")
	}
	local, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return err
	}
	url := "http://" + local.Addr().String() + "/"
	dash += "<hr>Storage: " + html.EscapeString(root) + "<p>Close the receiver console to stop receiving. Keep the pairing code private.</p></main>"
	fmt.Println("Storage:", root, "\nOpen on this PC:", url, "\nKeep this window running. Press Ctrl+C to stop.")
	if runtime.GOOS == "windows" {
		exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	}
	return http.Serve(local, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != local.Addr().String() || r.URL.Path != "/" || r.Method != "GET" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		io.WriteString(w, dash)
	}))
}
