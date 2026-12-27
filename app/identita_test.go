package main

import (
	"testing"
	"time"
)

func TestIdentita(t *testing.T) {
	for _, c := range []struct{ avuta, attesa string }{
		{componiIdentita("apfs", "/", "U", "/Users/a.jpg", 7, 1, 2), "i:U:7"},
		{componiIdentita("hfs", "/Volumes/D", "U", "/Volumes/D/a.jpg", 7, 1, 2), "i:U:7"},
		{componiIdentita("exfat", "/Volumes/D", "U", "/Volumes/D/mare/a.jpg", 7, 1, 2), "p:U:mare/a.jpg:1:2"},
		{componiIdentita("smbfs", "/Volumes/D", "", "/Volumes/D/a.jpg", 7, 1, -2), "p:/Volumes/D:a.jpg:1:-2"},
		{componiIdentita("nfs", "/Volumes/D", "", "/Volumes/D/\xe9\xe9.jpg", 7, 1, 2), "p:/Volumes/D:\ufffd\ufffd.jpg:1:2"},
		{componiIdentita("apfs", "/", "", "/Users/a.jpg", 7, 1, 2), "p:/:Users/a.jpg:1:2"},
		{componiIdentita("exfat", "/Volumes/D", "", "/Volumes/DD/a.jpg", 7, 1, 2), "p:/Volumes/D:/Volumes/DD/a.jpg:1:2"},
	} {
		if c.avuta != c.attesa {
			t.Error(c.avuta, "invece di", c.attesa)
		}
	}
}

func TestMillisecondiVersoLoZero(t *testing.T) {
	for _, c := range []struct {
		nanosecondi, millisecondi int64
	}{{1_500_000, 1}, {-1_500_000, -1}, {-500_000, 0}, {-2_000_000, -2}, {1_700_000_000_123_999_999, 1_700_000_000_123}} {
		if ms := millisecondi(time.Unix(0, c.nanosecondi)); ms != c.millisecondi {
			t.Error(c.nanosecondi, ms)
		}
	}
}
