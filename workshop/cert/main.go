// Certificate provisioning for Workshop. Private key returned only on the parent's pipe.
package main

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"math/big"
	"net"
	"os"
	"time"
)

func check(e error) {
	if e != nil {
		panic(e)
	}
}
func main() {
	ip := net.ParseIP(os.Args[1])
	if ip == nil || (!ip.IsPrivate() && !ip.IsLoopback()) {
		os.Exit(2)
	}
	k, e := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	check(e)
	serial, e := rand.Int(rand.Reader, new(big.Int).Lsh(big.NewInt(1), 126))
	check(e)
	t := x509.Certificate{SerialNumber: serial, Subject: pkix.Name{CommonName: "Mango Workshop"}, IPAddresses: []net.IP{ip}, NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().AddDate(1, 0, 0), KeyUsage: x509.KeyUsageDigitalSignature, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}, BasicConstraintsValid: true}
	b, e := x509.CreateCertificate(rand.Reader, &t, &t, &k.PublicKey, k)
	check(e)
	key, e := x509.MarshalPKCS8PrivateKey(k)
	check(e)
	check(pem.Encode(os.Stdout, &pem.Block{Type: "CERTIFICATE", Bytes: b}))
	check(pem.Encode(os.Stdout, &pem.Block{Type: "PRIVATE KEY", Bytes: key}))
}
