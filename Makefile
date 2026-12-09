# Makefile - CS-330 Semester Project, Topic 01: Thread Pools and OpenMP
#
#   make            build bench, tests and demo
#   make test       build and run the tests
#   make demo       build and run the live demo
#   make run        build and run the core speedup benchmark
#   make results    run every experiment and save CSV files in results/
#   make clean      remove the programs

CC      = gcc
CFLAGS  = -std=c11 -O2 -Wall -Wextra -pthread -fopenmp
LDLIBS  = -pthread -fopenmp

SRC     = src
COMMON  = $(SRC)/threadpool.c $(SRC)/workload.c
HEADERS = $(SRC)/threadpool.h $(SRC)/workload.h $(SRC)/timer.h

all: bench tests demo

bench: $(SRC)/bench.c $(COMMON) $(HEADERS)
	$(CC) $(CFLAGS) -o $@ $(SRC)/bench.c $(COMMON) $(LDLIBS)

tests: $(SRC)/tests.c $(COMMON) $(HEADERS)
	$(CC) $(CFLAGS) -o $@ $(SRC)/tests.c $(COMMON) $(LDLIBS)

demo: $(SRC)/demo.c $(COMMON) $(HEADERS)
	$(CC) $(CFLAGS) -o $@ $(SRC)/demo.c $(COMMON) $(LDLIBS)

test: tests
	./tests

run: bench
	./bench speedup

results: bench tests
	mkdir -p results
	./tests | tee results/tests_output.txt
	./bench all | tee results/bench_output.txt

clean:
	rm -f bench tests demo

.PHONY: all test run results clean
