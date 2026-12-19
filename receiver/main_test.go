package main

import (
	"archive/zip"
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hkdf"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"os"
	"path/filepath"
	"testing"
)

func transfer(t *testing.T, entry string) []byte {
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	for _, n := range []string{"WB/Parcel.txt", entry} {
		f, e := z.CreateHeader(&zip.FileHeader{Name: n, Method: zip.Store})
		if e != nil {
			t.Fatal(e)
		}
		f.Write([]byte("evidence"))
	}
	z.Close()
	head := make([]byte, 20)
	rand.Read(head[:16])
	binary.BigEndian.PutUint32(head[16:], uint32(b.Len()))
	k, _ := hkdf.Key(sha256.New, secret, head[:16], "ParcelGuard-v1", 48)
	block, _ := aes.NewCipher(k[:16])
	g, _ := cipher.NewGCM(block)
	return append(head, g.Seal(nil, make([]byte, 12), b.Bytes(), head)...)
}
func TestBackup(t *testing.T) {
	root = t.TempDir()
	rand.Read(secret)
	packet := transfer(t, "WB/photo.jpg")
	name, _, e := receive(bytes.NewReader(packet))
	if e != nil {
		t.Fatal(e)
	}
	for _, n := range []string{"Backup.zip", "WB/photo.jpg", "WB/Parcel.txt"} {
		if _, e = os.Stat(filepath.Join(root, name, n)); e != nil {
			t.Fatal(e)
		}
	}
	other, _, e := receive(bytes.NewReader(packet))
	if e != nil || other != name {
		t.Fatal("duplicate")
	}
	packet[len(packet)-1] ^= 1
	for _, bad := range [][]byte{packet, packet[:50], transfer(t, "../bad.jpg"), transfer(t, "WB/bad.exe")} {
		if _, _, e := receive(bytes.NewReader(bad)); e == nil {
			t.Fatal("invalid packet accepted")
		}
	}
	folders, _ := os.ReadDir(root)
	if len(folders) != 1 {
		t.Fatal("partial transfer left behind")
	}
}
