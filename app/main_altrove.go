//go:build !darwin

package main

import (
	"fmt"
	"os"
)

func main() {
	fmt.Println("Parete si avvia solo sul Mac.")
	os.Exit(1)
}
